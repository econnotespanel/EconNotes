import type { Tables } from '@/integrations/supabase/types';
import Layout from '@/components/Layout';
import { ReplyText } from '@/components/ReplyText';
import { useReplyFlow } from '@/lib/replyFlow';
import { useAuth } from '@/contexts/AuthContext';
import { useState, useRef, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import {
  Bot,
  Send,
  User,
  Loader2,
  Paperclip,
  FileText,
  X,
  Sparkles,
  ImagePlus,
  Calculator,
  CheckCircle2,
  BookOpen,
  Copy,
  Check,
  RotateCcw,
  ZoomIn,
  Clock,
  FileDown,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AssistantDocumentItem,
  AssistantImageItem,
  isSupportedImageFile,
  isUnsupportedImageFormat,
  MAX_IMAGE_ATTACHMENTS,
  processDocumentOrScannedPdf,
  processImageAttachment,
} from '@/lib/assistantAttachments';
import {
  AssistantProgressInfo,
  AssistantProgressStage,
  invokeAcademicAssistantResilient,
} from '@/lib/assistantClient';
import {
  exportAssistantQuestionsToPdf,
  extractExportableQuestionPairs,
  isExportableAssistantAnswer,
} from '@/lib/assistantPdfExport';

type SolveMode = 'step_by_step' | 'check_solution' | 'concept';

type AssistantNote = Pick<Tables<'notes'>, 'title' | 'course' | 'department' | 'description' | 'semester'>;

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  images?: Array<{ name: string; previewUrl: string }>;
  documentName?: string;
}

const MODE_OPTIONS: Array<{
  id: SolveMode;
  label: string;
  shortDesc: string;
  icon: typeof Calculator;
  quickPrompts: string[];
  defaultAttachmentPrompt: string;
}> = [
  {
    id: 'step_by_step',
    label: 'Adım Adım Soru Çözümü',
    shortDesc: 'Matematik, mühendislik ve sayısal soruları hiç adım atlamadan anlata anlata çözer.',
    icon: Calculator,
    quickPrompts: [
      'Görseldeki soruyu adım adım anlata anlata çöz',
      'İntegral / türev sorusunu ara işlemleri atlamadan çöz ve sağlamasını yap',
      'Devre / fizik sorusunu formüllerin mantığını açıklayarak çöz',
      'Lineer cebir / diferansiyel denklem sorusunu tane tane çöz',
    ],
    defaultAttachmentPrompt:
      'Yüklediğim görseldeki/dosyadaki soruyu dikkatlice incele; verilenleri, kullanılan formülleri ve her bir ara işlemi hiç atlamadan, anlata anlata adım adım çöz ve sonunda sağlamasını yap.',
  },
  {
    id: 'check_solution',
    label: 'Çözümümü Kontrol Et',
    shortDesc: 'Yüklediğin defter veya ekran fotoğrafındaki işlem hatasını bulur ve doğrusunu öğretir.',
    icon: CheckCircle2,
    quickPrompts: [
      'Fotoğraftaki çözümümü satır satır kontrol et, hatam varsa göster',
      'İşlem adımlarımda işaret veya formül hatası var mı?',
      'Bu soruda doğru sonuca ulaşmış mıyım, sağlamasını yapar mısın?',
    ],
    defaultAttachmentPrompt:
      'Yüklediğim görseldeki/dosyadaki çözümümü satır satır kontrol et. Doğru adımları belirt, hata yaptığım adımı neden hatalı olduğuyla birlikte açıkla ve doğru çözümü adım adım tamamla.',
  },
  {
    id: 'concept',
    label: 'Konu & Formül Anlatımı',
    shortDesc: 'Teoremlerin sezgisel mantığını, formüllerini ve sınav püf noktalarını anlatır.',
    icon: BookOpen,
    quickPrompts: [
      'Bu konunun temel formüllerini ve mantığını sıfırdan anlat',
      'Vize ve finalde bu konudan nasıl sorular çıkar?',
      'Yüklediğim ders notunu / görseli özetle ve örnek soru çöz',
    ],
    defaultAttachmentPrompt:
      'Yüklediğim görseldeki/dosyadaki konuyu, formüllerin sezgisel mantığını, önemli kavramları ve sınavda dikkat edilmesi gereken noktaları anlaşılır bir dille anlat.',
  },
];

const INITIAL_ASSISTANT_MESSAGE: ChatMessage = {
  role: 'assistant',
  content:
    'Merhaba! 🎓 Ben **EconNotes Akademik Asistanınızım**.\n\n**Matematik, Mühendislik, Fizik, İstatistik, Ekonometri** ve tüm üniversite derslerinizdeki soruları **hiçbir ara işlemi atlamadan, anlata anlata** çözmek için hazırım.\n\n- 🖼️ **Galeriden PNG / JPG Soru Resmi Gönderin:** Telefon galerinizden soru fotoğrafı veya ekran görüntüsü seçip doğrudan gönderebilirsiniz.\n- 📄 **PDF / Ders Notu Ekleyin:** PDF, Word veya slayt yükleyerek soru çözdürebilir ya da özet çıkarabilirsiniz.\n- ✍️ **Adım Adım Anlatım & Sağlama:** Her adımda hangi formülü *neden* kullandığımızı açıklar ve çözüm sonunda sağlama yaparım.\n- 📥 **EconNotes Temalı PDF Çıktısı:** Çözdürdüğünüz soruları tek tıkla EconNotes logolu ve vektörel formüllü **PDF** olarak dışa aktarabilirsiniz.',
};

const AcademicAssistant = () => {
  const { user, profile } = useAuth();
  const [mode, setMode] = useState<SolveMode>('step_by_step');
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_ASSISTANT_MESSAGE]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState('');
  const [solveProgress, setSolveProgress] = useState<AssistantProgressInfo>({
    stage: 'prepare',
    percent: 10,
    label: 'Soru analiz ediliyor...',
  });
  const [elapsedSec, setElapsedSec] = useState(0);
  const [activeRequestKind, setActiveRequestKind] = useState<'text' | 'image' | 'document'>('text');
  const [processingAttachment, setProcessingAttachment] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    pct: number;
    label: string;
    fileName: string;
  }>({ pct: 15, label: 'Dosya hazırlanıyor...', fileName: '' });
  const [notes, setNotes] = useState<AssistantNote[]>([]);
  const [attachedImages, setAttachedImages] = useState<AssistantImageItem[]>([]);
  const [attachedDocument, setAttachedDocument] = useState<AssistantDocumentItem | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [previewLightbox, setPreviewLightbox] = useState<{ url: string; name: string } | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const reveal = useReplyFlow(messages, loading);
  const scrollRef = useRef<HTMLDivElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);

  const activeModeConfig = MODE_OPTIONS.find((m) => m.id === mode) ?? MODE_OPTIONS[0];

  useEffect(() => {
    const fetchNotes = async () => {
      const { data } = await supabase
        .from('notes')
        .select('title, course, description, department, semester')
        .limit(50);
      setNotes(data || []);
    };
    fetchNotes();
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, processingAttachment]);

  // Smooth elapsed-time counter & gentle progress creep during deep reasoning
  useEffect(() => {
    if (!loading) {
      setElapsedSec(0);
      return;
    }
    const interval = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
      setSolveProgress((prev) => {
        if (prev.percent >= 92) return prev;
        const step = prev.stage === 'solve' ? 2 : 1;
        return { ...prev, percent: Math.min(92, prev.percent + step) };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [loading]);

  const handleIncomingFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setProcessingAttachment(true);
    setUploadProgress({
      pct: 12,
      label: `${files[0].name} okunuyor...`,
      fileName: files[0].name,
    });
    try {
      let currentImgCount = attachedImages.length;
      const newImages: AssistantImageItem[] = [];

      for (const file of files) {
        setUploadProgress({
          pct: 18,
          label: `${file.name} hazırlanıyor...`,
          fileName: file.name,
        });
        if (isSupportedImageFile(file)) {
          if (currentImgCount >= MAX_IMAGE_ATTACHMENTS) {
            toast.warning(`En fazla ${MAX_IMAGE_ATTACHMENTS} adet soru görseli ekleyebilirsiniz.`);
            continue;
          }
          const processed = await processImageAttachment(file, (pct, label) => {
            setUploadProgress({ pct, label, fileName: file.name });
          });
          newImages.push(processed);
          currentImgCount++;
        } else if (isUnsupportedImageFormat(file)) {
          toast.error('Lütfen galeriden PNG, JPG/JPEG veya WebP formatında bir görsel seçin.');
        } else {
          const result = await processDocumentOrScannedPdf(file, (pct, label) => {
            setUploadProgress({ pct, label, fileName: file.name });
          });
          if (result.scannedImages && result.scannedImages.length > 0) {
            const slotsLeft = Math.max(0, MAX_IMAGE_ATTACHMENTS - currentImgCount);
            const toAdd = result.scannedImages.slice(0, slotsLeft || 1);
            newImages.push(...toAdd);
            currentImgCount += toAdd.length;
            toast.success(`${file.name} görsel olarak çözümlendi (${toAdd.length} sayfa hazır).`);
          } else if (result.document) {
            setAttachedDocument(result.document);
            toast.success(`${file.name} yüklendi. Sorunuzu yazabilir veya doğrudan gönderebilirsiniz.`);
          }
        }
      }

      if (newImages.length > 0) {
        setAttachedImages((prev) => [...prev, ...newImages].slice(0, MAX_IMAGE_ATTACHMENTS));
        toast.success(
          newImages.length === 1
            ? `${newImages[0].name} AI Vision analizi için hazır!`
            : `${newImages.length} soru görseli AI Vision analizi için hazır!`,
        );
      }
    } catch (err: unknown) {
      toast.error((err instanceof Error && err.message) || 'Dosya yüklenirken bir hata oluştu.');
    } finally {
      setProcessingAttachment(false);
      if (galleryInputRef.current) galleryInputRef.current.value = '';
      if (documentInputRef.current) documentInputRef.current.value = '';
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageFiles = items
      .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((f): f is File => Boolean(f));

    if (imageFiles.length > 0) {
      e.preventDefault();
      await handleIncomingFiles(imageFiles);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer?.files?.length) {
      await handleIncomingFiles(e.dataTransfer.files);
    }
  };

  const removeImage = (id: string) => {
    setAttachedImages((prev) => prev.filter((img) => img.id !== id));
  };

  const resetConversation = () => {
    if (loading) return;
    setMessages([INITIAL_ASSISTANT_MESSAGE]);
    setAttachedImages([]);
    setAttachedDocument(null);
    setInput('');
  };

  const copyMessageContent = async (content: string, index: number) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedIndex(index);
      toast.success('Çözüm panoya kopyalandı.');
      setTimeout(() => setCopiedIndex(null), 2000);
    } catch {
      toast.error('Kopyalama başarısız oldu.');
    }
  };

  const studentDisplayName = useMemo(
    () =>
      profile?.full_name?.trim() ||
      String(user?.user_metadata?.full_name || user?.user_metadata?.name || '').trim() ||
      user?.email?.split('@')[0] ||
      undefined,
    [profile?.full_name, user?.email, user?.user_metadata],
  );

  const exportablePairs = useMemo(() => extractExportableQuestionPairs(messages), [messages]);

  const handleExportSinglePdf = (assistantIndex: number) => {
    const singleItems = extractExportableQuestionPairs(messages, assistantIndex);
    exportAssistantQuestionsToPdf({
      mode,
      studentName: studentDisplayName,
      items: singleItems,
    });
  };

  const handleExportAllPdf = () => {
    exportAssistantQuestionsToPdf({
      mode,
      studentName: studentDisplayName,
      items: exportablePairs,
    });
  };

  const hasAttachments = attachedImages.length > 0 || Boolean(attachedDocument);
  const canSend = !loading && !processingAttachment && (input.trim().length > 0 || hasAttachments);

  const sendMessage = async () => {
    if (!canSend) return;

    const typedText = input.trim();
    const effectivePrompt = typedText || activeModeConfig.defaultAttachmentPrompt;

    const currentImages = [...attachedImages];
    const currentDocument = attachedDocument;

    setInput('');
    setAttachedImages([]);
    setAttachedDocument(null);

    let fullMessage = effectivePrompt;
    if (currentDocument) {
      fullMessage = `[Yüklenen belge: ${currentDocument.name}]\n\nBelge içeriği:\n${currentDocument.textContent}\n\nKullanıcının isteği: ${effectivePrompt}`;
    }

    const userBubbleText =
      typedText ||
      (currentImages.length > 0
        ? 'Görseldeki soruyu adım adım anlata anlata çöz.'
        : `${currentDocument?.name} belgesini incele ve açıkla.`);

    const historySnapshot = messages
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 12_000) }));

    const reqKind: 'text' | 'image' | 'document' =
      currentImages.length > 0 ? 'image' : currentDocument ? 'document' : 'text';
    setActiveRequestKind(reqKind);
    setSolveProgress({
      stage: 'prepare',
      percent: 10,
      label:
        reqKind === 'image'
          ? 'Soru görseli analiz için hazırlanıyor...'
          : reqKind === 'document'
          ? `${currentDocument?.name} ders notu taranıyor...`
          : 'Soru analiz ediliyor...',
    });

    setMessages((prev) => [
      ...prev,
      {
        role: 'user',
        content: userBubbleText,
        images:
          currentImages.length > 0
            ? currentImages.map((img) => ({ name: img.name, previewUrl: img.previewUrl }))
            : undefined,
        documentName: currentDocument?.name,
      },
    ]);
    setLoading(true);

    try {
      // Kullanıcı kendi ders notunu/dosyasını yüklediyse platformdaki diğer bölümlerin notlarını bağlama karıştırma
      const notesContext = currentDocument
        ? ''
        : notes
            .map(
              (n) =>
                `- ${n.title} (${n.course}, ${n.department}, ${n.semester}): ${n.description || 'Açıklama yok'}`,
            )
            .join('\n');

      const reply = await invokeAcademicAssistantResilient({
        userQuestion: effectivePrompt,
        fullMessageWithDoc: fullMessage,
        documentText: currentDocument?.textContent,
        documentName: currentDocument?.name,
        mode,
        notesContext,
        history: historySnapshot,
        images: currentImages,
        onStatus: setLoadingStatus,
        onProgress: (info) => {
          setLoadingStatus(info.label);
          setSolveProgress((prev) => ({
            stage: info.stage,
            percent: Math.max(prev.percent, info.percent),
            label: info.label,
          }));
        },
      });

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: reply || 'Yanıt alınamadı.',
        },
      ]);
    } catch (error: unknown) {
      // Restore attachments & input so user can retry immediately with one tap
      if (currentImages.length > 0) setAttachedImages(currentImages);
      if (currentDocument) setAttachedDocument(currentDocument);
      if (typedText) setInput(typedText);

      const errMsg =
        error instanceof Error && typeof error.message === 'string' &&
        error.message.length < 220 &&
        !/failed to (send|fetch)|load failed|edge function/i.test(error.message)
          ? error.message
          : 'Üzgünüm, şu anda yanıt oluşturulamadı. Görseliniz ve sorunuz korundu. Lütfen tekrar göndermeyi deneyin.';
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: errMsg,
        },
      ]);
    } finally {
      setLoading(false);
      setLoadingStatus('');
    }
  };

  return (
    <Layout>
      <div
        className="mx-auto flex min-h-[min(720px,calc(100dvh-9.5rem))] w-full max-w-4xl flex-col gap-3.5 animate-fade-in"
        onDragOver={(e) => {
          e.preventDefault();
          if (!isDragging) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setIsDragging(false);
        }}
        onDrop={handleDrop}
      >
        {/* Header & Problem Solving Modes */}
        <div className="rounded-[22px] border border-slate-200/85 dark:border-slate-800/90 bg-card p-4 shadow-[var(--panel-shadow)] sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                <Bot className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">Akademik Asistan</h1>
                  <span className="inline-flex items-center gap-1 rounded-full border border-blue-200/80 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
                    <Calculator className="h-3 w-3" />
                    Matematik &amp; Mühendislik Çözücü
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  Galeriden <strong>PNG / JPG</strong> soru fotoğrafı seçin veya <strong>PDF</strong> yükleyin; en zor soruları adım adım, formüllerin mantığını anlata anlata çözelim.
                </p>
              </div>
            </div>

            {messages.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
                {exportablePairs.length > 0 && (
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={handleExportAllPdf}
                    disabled={loading}
                    className="h-8 rounded-xl text-xs shadow-sm"
                  >
                    <FileDown className="mr-1.5 h-3.5 w-3.5" />
                    {exportablePairs.length > 1
                      ? `Tümünü PDF İndir (${exportablePairs.length})`
                      : 'Soruyu PDF İndir'}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={resetConversation}
                  disabled={loading}
                  className="h-8 rounded-xl text-xs"
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Yeni Soru
                </Button>
              </div>
            )}
          </div>

          {/* Mode Selector Tabs */}
          <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {MODE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const isActive = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-all ${
                    isActive
                      ? 'border-primary bg-primary/10 shadow-sm ring-1 ring-primary/25'
                      : 'border-border/70 bg-card/60 hover:border-primary/40 hover:bg-card'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      isActive ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-foreground">{opt.label}</div>
                    <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                      {opt.shortDesc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Starter Prompts */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {activeModeConfig.quickPrompts.map((prompt) => (
              <Button
                key={prompt}
                type="button"
                variant="outline"
                size="sm"
                className="h-auto min-h-8 whitespace-normal rounded-full bg-background/70 px-3 py-1 text-left text-[11px] sm:text-xs"
                onClick={() => setInput(prompt)}
              >
                <Sparkles className="mr-1.5 h-3 w-3 shrink-0 text-primary" />
                {prompt}
              </Button>
            ))}
          </div>
        </div>

        {/* Chat Area */}
        <Card
          className={`glass-card relative flex min-h-[25rem] flex-1 flex-col overflow-hidden rounded-2xl transition-colors ${
            isDragging ? 'border-2 border-dashed border-primary bg-primary/5' : ''
          }`}
        >
          {isDragging && (
            <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-background/85 backdrop-blur-sm">
              <ImagePlus className="h-10 w-10 text-primary" />
              <p className="text-sm font-semibold text-foreground">
                PNG, JPG soru görselini veya PDF dosyasını buraya bırakın
              </p>
            </div>
          )}

          <ScrollArea className="min-h-0 flex-1">
            <div className="p-3 sm:p-5">
              <div className="space-y-4">
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex gap-2.5 sm:gap-3 ${
                      msg.role === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {msg.role === 'assistant' && (
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15">
                        <Bot className="h-4 w-4 text-primary" />
                      </div>
                    )}

                    <div
                      className={`max-w-[90%] break-words rounded-2xl p-3.5 text-sm shadow-sm sm:max-w-[84%] ${
                        msg.role === 'user'
                          ? 'rounded-br-sm bg-primary text-primary-foreground'
                          : 'rounded-bl-sm border border-border/80 bg-card/95 text-foreground'
                      }`}
                    >
                      {/* User uploaded images inside message bubble */}
                      {msg.images && msg.images.length > 0 && (
                        <div className="mb-2.5 flex flex-wrap gap-2">
                          {msg.images.map((img, imgIdx) => (
                            <button
                              key={imgIdx}
                              type="button"
                              onClick={() => setPreviewLightbox({ url: img.previewUrl, name: img.name })}
                              className="group relative overflow-hidden rounded-xl border border-white/25 bg-black/10"
                              title="Görseli büyüt"
                            >
                              <img
                                src={img.previewUrl}
                                alt={img.name}
                                className="max-h-44 max-w-[220px] object-contain transition-transform group-hover:scale-[1.02]"
                              />
                              <span className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100">
                                <ZoomIn className="h-3.5 w-3.5" />
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {msg.documentName && (
                        <div className="mb-2 inline-flex items-center gap-1.5 rounded-lg bg-black/15 px-2.5 py-1 text-xs font-medium">
                          <FileText className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate max-w-[220px]">{msg.documentName}</span>
                        </div>
                      )}

                      {msg.role === 'assistant' ? (
                        <div>
                          <ReplyText flow={reveal.forMessage(msg)} content={msg.content} />
                          {i > 0 && (
                            <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5 border-t border-border/50 pt-2">
                              {isExportableAssistantAnswer(msg.content) && (
                                <button
                                  type="button"
                                  onClick={() => handleExportSinglePdf(i)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/20"
                                >
                                  <FileDown className="h-3.5 w-3.5" />
                                  <span>PDF Olarak Dışa Aktar</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => copyMessageContent(msg.content, i)}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                              >
                                {copiedIndex === i ? (
                                  <>
                                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                                    <span>Kopyalandı</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    <span>Çözümü Kopyala</span>
                                  </>
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="whitespace-pre-wrap leading-relaxed">{msg.content}</span>
                      )}
                    </div>

                    {msg.role === 'user' && (
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary">
                        <User className="h-4 w-4 text-primary-foreground" />
                      </div>
                    )}
                  </div>
                ))}

                {loading && (() => {
                  const stageOrder: AssistantProgressStage[] =
                    activeRequestKind === 'text'
                      ? ['prepare', 'solve', 'verify']
                      : ['prepare', 'ocr', 'solve', 'verify'];

                  const stageLabels: Record<AssistantProgressStage, string> = {
                    prepare:
                      activeRequestKind === 'image'
                        ? 'Görsel netliği ve soru alanı doğrulanıyor'
                        : activeRequestKind === 'document'
                        ? 'Ders notu sayfaları analiz için hazırlanıyor'
                        : 'Sorunun konusu ve verilenler belirleniyor',
                    ocr:
                      activeRequestKind === 'image'
                        ? 'El yazısı, matrisler, tablolar ve şekiller AI Vision ile okunuyor'
                        : 'Ders notundaki ilgili bölümler ve formüller taranıyor',
                    solve: 'Adım adım matematiksel / akademik çözüm oluşturuluyor',
                    verify: 'LaTeX denklemler ve sağlama adımları düzenleniyor',
                  };

                  const currentStageIdx = Math.max(0, stageOrder.indexOf(solveProgress.stage));

                  return (
                    <div className="flex justify-start gap-2.5 sm:gap-3 animate-fade-in">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15">
                        <Bot className="h-4 w-4 text-primary" />
                      </div>

                      <div className="w-full max-w-[92%] sm:max-w-[540px] rounded-2xl rounded-bl-sm border border-primary/25 bg-card/95 p-4 shadow-md">
                        {/* Top Header + Elapsed Time + Percentage */}
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                            <span className="truncate text-xs sm:text-sm font-semibold text-foreground">
                              {activeRequestKind === 'image'
                                ? 'Görseldeki Soru Çözümleniyor'
                                : activeRequestKind === 'document'
                                ? 'Ders Notu Analiz Ediliyor'
                                : 'Adım Adım Çözüm Hazırlanıyor'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                              <Clock className="h-3 w-3" />
                              {elapsedSec} sn
                            </span>
                            <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-bold text-primary">
                              %{solveProgress.percent}
                            </span>
                          </div>
                        </div>

                        {/* Animated Progress Bar */}
                        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-primary via-blue-500 to-emerald-500 transition-all duration-500 ease-out"
                            style={{ width: `${Math.max(8, Math.min(100, solveProgress.percent))}%` }}
                          />
                        </div>

                        {/* Current Live Sub-Status */}
                        <p className="mt-2 text-xs text-primary/90 font-medium">
                          {loadingStatus || solveProgress.label}
                        </p>

                        {/* Multi-Step Visual Checklist */}
                        <div className="mt-3 space-y-1.5 border-t border-border/60 pt-2.5">
                          {stageOrder.map((st, idx) => {
                            const isDone = idx < currentStageIdx;
                            const isCurrent = idx === currentStageIdx;
                            return (
                              <div
                                key={st}
                                className={`flex items-center gap-2 text-xs transition-colors ${
                                  isCurrent
                                    ? 'font-medium text-foreground'
                                    : isDone
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-muted-foreground/60'
                                }`}
                              >
                                {isDone ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                ) : isCurrent ? (
                                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" />
                                ) : (
                                  <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-muted-foreground/35" />
                                )}
                                <span>{stageLabels[st]}</span>
                              </div>
                            );
                          })}
                        </div>

                        {activeRequestKind === 'image' && (
                          <p className="mt-2.5 rounded-lg bg-muted/50 px-2.5 py-1.5 text-[11px] leading-relaxed text-muted-foreground">
                            💡 Tam sayfa ders kitabı fotoğraflarında tablo ve tüm alt sorular okunduğu için işlem birkaç saniye sürebilir. Tek bir soruyu yakından kırparak yüklerseniz çok daha hızlı çözülür.
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Prominent File / Note Upload Loading Card inside Chat Stream */}
                {processingAttachment && (
                  <div className="flex justify-center py-2 animate-fade-in">
                    <div className="w-full max-w-md rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/10 via-card to-card p-4 shadow-lg">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                            <Loader2 className="h-5 w-5 animate-spin" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-foreground">
                              Ders Notu / Görsel Yükleniyor...
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {uploadProgress.fileName || 'Dosya işleniyor'}
                            </p>
                          </div>
                        </div>
                        <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-bold text-primary">
                          %{uploadProgress.pct}
                        </span>
                      </div>

                      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-primary to-blue-500 transition-all duration-300 ease-out"
                          style={{ width: `${Math.max(10, Math.min(100, uploadProgress.pct))}%` }}
                        />
                      </div>

                      <p className="mt-2 text-xs font-medium text-primary/90">
                        {uploadProgress.label}
                      </p>
                    </div>
                  </div>
                )}

                <div ref={scrollRef} />
              </div>
            </div>
          </ScrollArea>

          {/* Attached Images & Document Preview Strip */}
          {(attachedImages.length > 0 || attachedDocument || processingAttachment) && (
            <div className="border-t border-border/60 bg-muted/35 px-3 py-2.5 sm:px-4">
              <div className="flex flex-wrap items-center gap-2.5">
                {attachedImages.map((img) => (
                  <div
                    key={img.id}
                    className="group relative flex items-center gap-2 rounded-xl border border-primary/25 bg-card p-1.5 pr-2.5 shadow-sm"
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewLightbox({ url: img.previewUrl, name: img.name })}
                      className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-border bg-muted"
                      title="Önizlemeyi büyüt"
                    >
                      <img
                        src={img.previewUrl}
                        alt={img.name}
                        className="h-full w-full object-cover"
                      />
                    </button>
                    <div className="min-w-0 max-w-[130px]">
                      <p className="truncate text-xs font-medium text-foreground">{img.name}</p>
                      <p className="text-[10px] text-muted-foreground">{img.sizeLabel}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeImage(img.id)}
                      aria-label={`${img.name} görselini kaldır`}
                      className="ml-1 flex h-5 w-5 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:bg-destructive hover:text-destructive-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}

                {attachedDocument && (
                  <div className="flex items-center gap-2 rounded-xl border border-primary/25 bg-card px-3 py-2 text-xs shadow-sm">
                    <FileText className="h-4 w-4 shrink-0 text-primary" />
                    <div className="min-w-0 max-w-[180px]">
                      <p className="truncate font-medium text-foreground">{attachedDocument.name}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {attachedDocument.pages ? `${attachedDocument.pages} sayfa · ` : ''}
                        {attachedDocument.sizeLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttachedDocument(null)}
                      aria-label="Belgeyi kaldır"
                      className="ml-1 flex h-5 w-5 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:bg-destructive hover:text-destructive-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}

                {processingAttachment && (
                  <div className="flex w-full items-center justify-between gap-3 rounded-xl border border-primary/30 bg-card px-3.5 py-2.5 text-xs shadow-sm">
                    <div className="flex items-center gap-2 min-w-0">
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                      <span className="truncate font-medium text-foreground">
                        {uploadProgress.label}
                      </span>
                    </div>
                    <span className="shrink-0 font-bold text-primary">%{uploadProgress.pct}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Input Composer */}
          <div className="border-t border-border bg-card/80 p-3 sm:p-4">
            <div className="flex items-end gap-2">
              {/* Hidden Gallery Image Input (PNG, JPG, JPEG, WebP - opens mobile photo gallery directly) */}
              <input
                type="file"
                ref={galleryInputRef}
                className="hidden"
                accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                multiple
                onChange={(e) => {
                  if (e.target.files) void handleIncomingFiles(e.target.files);
                }}
              />

              {/* Hidden Document + Image Input (PDF, DOCX, PPTX, TXT, PNG, JPG) */}
              <input
                type="file"
                ref={documentInputRef}
                className="hidden"
                accept=".png,.jpg,.jpeg,.webp,.pdf,.docx,.pptx,.txt,.md,.csv,image/png,image/jpeg,application/pdf"
                onChange={(e) => {
                  if (e.target.files) void handleIncomingFiles(e.target.files);
                }}
              />

              <Button
                type="button"
                variant="outline"
                disabled={loading || processingAttachment}
                className="h-10 shrink-0 gap-1.5 rounded-xl border-primary/30 bg-primary/5 px-2.5 text-primary hover:bg-primary/15 hover:text-primary sm:px-3"
                onClick={() => galleryInputRef.current?.click()}
                title="Galeriden PNG veya JPG soru resmi seç"
                aria-label="Galeriden PNG veya JPG soru resmi seç"
              >
                <ImagePlus className="h-4 w-4 shrink-0" />
                <span className="hidden text-xs font-semibold sm:inline">Resim Seç</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={loading || processingAttachment}
                className="h-10 w-10 shrink-0 rounded-xl"
                onClick={() => documentInputRef.current?.click()}
                title="PDF, Word, Slayt veya Resim yükle"
                aria-label="PDF veya dosya yükle"
              >
                <Paperclip className="h-4 w-4" />
              </Button>

              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onPaste={handlePaste}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder={
                  hasAttachments
                    ? 'İsterseniz ek not yazın (örn. "Sadece b şıkkını çöz") veya doğrudan gönderin...'
                    : 'Matematik/mühendislik sorunuzu yazın veya galeriden PNG/JPG soru resmi seçin...'
                }
                className="min-h-10 max-h-36 flex-1 resize-none rounded-xl py-2.5 text-sm"
                rows={1}
              />

              <Button
                type="button"
                onClick={() => void sendMessage()}
                disabled={!canSend}
                size="icon"
                aria-label="Soruyu gönder"
                className="h-10 w-10 shrink-0 rounded-xl gradient-primary text-primary-foreground"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>

            <p className="mt-2 text-[11px] text-muted-foreground">
              💡 <strong>İpucu:</strong> Galeriden <strong>PNG / JPG</strong> soru fotoğrafı seçebilir, ekran görüntüsünü doğrudan yapıştırabilir (<kbd className="rounded border border-border bg-muted px-1 py-0.5 font-mono text-[10px]">Ctrl+V</kbd>) veya <strong>PDF</strong> ekleyebilirsiniz.
            </p>
          </div>
        </Card>
      </div>

      {/* Full-size Image Lightbox */}
      <Dialog
        open={Boolean(previewLightbox)}
        onOpenChange={(open) => {
          if (!open) setPreviewLightbox(null);
        }}
      >
        <DialogContent className="max-w-3xl overflow-hidden rounded-2xl p-3 sm:p-4">
          <DialogTitle className="truncate pr-6 text-sm font-semibold">
            {previewLightbox?.name || 'Soru Görseli'}
          </DialogTitle>
          {previewLightbox && (
            <div className="flex max-h-[78dvh] items-center justify-center overflow-auto rounded-xl bg-muted/40 p-2">
              <img
                src={previewLightbox.url}
                alt={previewLightbox.name}
                className="max-h-[74dvh] w-auto rounded-lg object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Layout>
  );
};

export default AcademicAssistant;
