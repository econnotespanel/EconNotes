import Layout from '@/components/Layout';
import PageHeader from '@/components/PageHeader';
import SignedImage from '@/components/SignedImage';
import { openSignedNote } from '@/lib/storageUrl';
import { useAuth } from '@/contexts/AuthContext';
import { useCallback, useEffect, useState, useRef } from 'react';
import type { Tables, TablesInsert } from '@/integrations/supabase/types';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from 'sonner';
import { Plus, Megaphone, Edit, Trash2, Share2, SortAsc, SortDesc, Search, Eye, MessageSquare, Smile, Pencil, Upload, FileIcon, Image as ImageIcon, X } from 'lucide-react';
import { sendOneSignalNotification } from '@/lib/onesignal';
import {
  broadcastNewAnnouncement,
  markLocalAnnouncementCreated,
  notifyAnnouncementsUpdated,
} from '@/lib/deviceNotifications';

const EMOJIS = ['👍','👎','❤️','🔥','💯','🎓','📚','✅','❌','🙏','👏','🤔','😊','🥳','💪','📝','⭐','😀','😂','😍'];

const Announcements = () => {
  const { user, profile, isAdmin } = useAuth();
  const [announcements, setAnnouncements] = useState<Tables<'announcements'>[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Tables<'announcements'> | null>(null);
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmUpload, setConfirmUpload] = useState(false);
  const [form, setForm] = useState({ title: '', content: '' });
  const [viewCounts, setViewCounts] = useState<Record<string, number>>({});
  const [comments, setComments] = useState<Record<string, Tables<'comments'>[]>>({});
  const [newComment, setNewComment] = useState<Record<string, string>>({});
  const [showComments, setShowComments] = useState<Record<string, boolean>>({});
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const userId = user?.id;
  const fetchData = useCallback(async () => {
    const { data } = await supabase.from('announcements').select('*').order('created_at', { ascending: sortOrder === 'asc' });
    setAnnouncements(data || []);
    setLoading(false);

    if (userId && data && data.length > 0) {
      // Single bulk upsert instead of N+1 sequential queries
      await supabase.from('announcement_views').upsert(
        data.map((a) => ({ announcement_id: a.id, user_id: userId })),
        { onConflict: 'announcement_id,user_id', ignoreDuplicates: true },
      );
      notifyAnnouncementsUpdated();
    }

    if (data) {
      const { data: views } = await supabase.from('announcement_views').select('announcement_id');
      const counts: Record<string, number> = {};
      (views || []).forEach((v) => { counts[v.announcement_id] = (counts[v.announcement_id] || 0) + 1; });
      setViewCounts(counts);
    }

    if (data) {
      const { data: allComments } = await supabase.from('comments').select('*').eq('entity_type', 'announcement').order('created_at', { ascending: true });
      const grouped: Record<string, Tables<'comments'>[]> = {};
      (allComments || []).forEach((c) => {
        if (!grouped[c.entity_id]) grouped[c.entity_id] = [];
        grouped[c.entity_id].push(c);
      });
      setComments(grouped);
    }
  }, [sortOrder, userId]);

  useEffect(() => { void fetchData(); }, [fetchData]);

  const handleSubmit = async () => {
    if (!form.title || !form.content) { toast.error('Lütfen tüm alanları doldurun.'); return; }

    let attachmentUrl = editingItem?.attachment_url || null;
    let attachmentName = editingItem?.attachment_name || null;
    let attachmentType = editingItem?.attachment_type || null;

    if (attachmentFile) {
      const { validateUploadFile, buildSafeStoragePath } = await import('@/lib/fileSecurity');
      const validation = await validateUploadFile(attachmentFile, 'announcement');
      if (!validation.ok || !validation.safeExtension) {
        toast.error(validation.error || 'Güvensiz veya desteklenmeyen ek dosya.');
        return;
      }
      setUploadingFile(true);
      const filePath = buildSafeStoragePath('announcements', validation.safeExtension);
      const { error: uploadError } = await supabase.storage
        .from('notes')
        .upload(filePath, attachmentFile, { contentType: validation.normalizedMime });
      if (uploadError) { toast.error('Dosya yüklenemedi.'); setUploadingFile(false); return; }
      attachmentUrl = filePath;
      attachmentName = attachmentFile.name;
      attachmentType = (validation.normalizedMime || '').startsWith('image/') ? 'image' : 'file';
      setUploadingFile(false);
    }

    const data: TablesInsert<'announcements'> = {
      title: form.title, content: form.content,
      user_id: user!.id, author_name: profile?.full_name || '',
      attachment_url: attachmentUrl, attachment_name: attachmentName, attachment_type: attachmentType,
    };

    if (editingItem) {
      data.edited_at = new Date().toISOString();
      const { error } = await supabase.from('announcements').update(data).eq('id', editingItem.id);
      if (error) { toast.error('Güncellenemedi.'); return; }
      toast.success('Duyuru güncellendi!');
    } else {
      const { data: created, error } = await supabase
        .from('announcements')
        .insert(data)
        .select('id, title, content, user_id, created_at')
        .single();
      if (error) { toast.error('Eklenemedi: ' + error.message); return; }
      toast.success('Duyuru eklendi!');

      // Mark locally created in this tab so this tab doesn't double-toast while other devices DO get notified
      markLocalAnnouncementCreated(created?.id || data.title);
      markLocalAnnouncementCreated(data.title);
      notifyAnnouncementsUpdated();

      // 1. Broadcast announcement notification to all connected devices in real-time (collision-free)
      void broadcastNewAnnouncement({
        id: created?.id,
        title: data.title,
        content: data.content,
        user_id: user?.id,
        created_at: created?.created_at || new Date().toISOString(),
      });

      // 2. OneSignal Cloud Push: Delivers directly to iPhone lock screens & Android devices even when website is closed
      void sendOneSignalNotification(data.title, data.content).then((res) => {
        if (res.success) {
          toast.success('Bildirim servisi duyuruyu sıraya aldı.');
        } else {
          toast.warning('Duyuru kaydedildi. ' + res.reason);
        }
      });
    }

    setDialogOpen(false); setEditingItem(null); setForm({ title: '', content: '' }); setConfirmUpload(false); setAttachmentFile(null); fetchData();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('announcements').delete().eq('id', id);
    if (error) { toast.error('Silinemedi.'); return; }
    toast.success('Duyuru silindi!');
    notifyAnnouncementsUpdated();
    fetchData();
  };

  const handleEdit = (item: Tables<'announcements'>) => {
    setEditingItem(item);
    setForm({ title: item.title, content: item.content });
    setAttachmentFile(null);
    setDialogOpen(true);
  };

  const shareAnnouncement = (a: Tables<'announcements'>, platform: string) => {
    const text = `📢 ${a.title}: ${a.content}`;
    const encoded = encodeURIComponent(text);
    const urls: Record<string, string> = {
      whatsapp: `https://wa.me/?text=${encoded}`,
      twitter: `https://twitter.com/intent/tweet?text=${encoded}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?quote=${encoded}`,
    };
    if (urls[platform]) {
      window.open(urls[platform], '_blank', 'noopener,noreferrer');
    }
  };

  const addComment = async (announcementId: string) => {
    const text = newComment[announcementId]?.trim();
    if (!text) return;
    const { error } = await supabase.from('comments').insert({
      user_id: user!.id, user_name: profile?.full_name || '',
      entity_type: 'announcement', entity_id: announcementId, content: text,
    });
    if (error) { toast.error('Yorum eklenemedi.'); return; }
    setNewComment(prev => ({ ...prev, [announcementId]: '' })); fetchData();
  };

  const addEmojiComment = async (announcementId: string, emoji: string) => {
    const { error } = await supabase.from('comments').insert({
      user_id: user!.id, user_name: profile?.full_name || '',
      entity_type: 'announcement', entity_id: announcementId, content: emoji,
    });
    if (error) { toast.error('Emoji eklenemedi.'); return; }
    fetchData();
  };

  const formatDateTime = (dateStr: string) => {
    const d = new Date(dateStr);
    return `${d.toLocaleDateString('tr-TR')} ${d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`;
  };

  const filtered = announcements.filter(a =>
    a.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    a.content.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <Layout>
      <div className="space-y-5 animate-fade-in">
        <PageHeader
          surface="hero"
          title="Duyurular"
          description="Platformdaki güncel haberleri, ders duyurularını ve önemli bilgilendirmeleri takip edin."
          icon={Megaphone}
          actions={
            isAdmin ? (
              <Dialog open={dialogOpen} onOpenChange={(v) => { setDialogOpen(v); if (!v) { setEditingItem(null); setConfirmUpload(false); setAttachmentFile(null); } }}>
                <DialogTrigger asChild>
                  <Button className="w-full rounded-full bg-white text-[#0c265c] hover:bg-blue-50 font-bold shadow-sm sm:w-auto">
                    <Plus className="mr-1.5 h-4 w-4" /> Duyuru Ekle
                  </Button>
                </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{editingItem ? 'Duyuruyu Düzenle' : 'Yeni Duyuru'}</DialogTitle>
                </DialogHeader>
                {!confirmUpload ? (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label>Başlık</Label>
                      <Input value={form.title} onChange={(e) => setForm({...form, title: e.target.value})} placeholder="Duyuru başlığı" />
                    </div>
                    <div className="space-y-2">
                      <Label>İçerik</Label>
                      <Textarea value={form.content} onChange={(e) => setForm({...form, content: e.target.value})} placeholder="Duyuru içeriği" rows={5} />
                    </div>
                    <div className="space-y-2">
                      <Label>Dosya / Görsel Ekle (Opsiyonel)</Label>
                      <input type="file" ref={fileInputRef} className="hidden" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar" onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)} />
                      {attachmentFile ? (
                        <div className="flex items-center gap-2 rounded-xl border border-border/70 bg-muted/50 p-2.5 text-sm">
                          {attachmentFile.type.startsWith('image/') ? <ImageIcon className="h-4 w-4 text-primary" /> : <FileIcon className="h-4 w-4 text-primary" />}
                          <span className="flex-1 truncate">{attachmentFile.name}</span>
                          <Button variant="ghost" size="sm" onClick={() => setAttachmentFile(null)}><X className="h-3 w-3" /></Button>
                        </div>
                      ) : (
                        <Button variant="outline" className="w-full" onClick={() => fileInputRef.current?.click()}>
                          <Upload className="h-4 w-4 mr-2" /> Dosya Seç
                        </Button>
                      )}
                      {editingItem?.attachment_url && !attachmentFile && (
                        <p className="text-xs text-muted-foreground">Mevcut ek: {editingItem.attachment_name}</p>
                      )}
                    </div>
                    <Button variant="cta" className="w-full" onClick={() => setConfirmUpload(true)}>
                      {editingItem ? 'Güncelle' : 'Duyuruyu Yayınla'}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4 text-center">
                    <p className="font-medium">Bu duyuruyu yayınlamak istediğinize emin misiniz?</p>
                    <div className="flex gap-3 justify-center">
                      <Button variant="outline" onClick={() => setConfirmUpload(false)}>İptal</Button>
                      <Button className="gradient-primary text-primary-foreground" onClick={handleSubmit} disabled={uploadingFile}>
                        {uploadingFile ? 'Yükleniyor...' : 'Evet, Yayınla'}
                      </Button>
                    </div>
                  </div>
                )}
              </DialogContent>
            </Dialog>
            ) : null
          }
        />

        <div className="flex flex-col gap-3 rounded-[20px] border border-slate-200/85 dark:border-slate-800 bg-card p-3.5 shadow-sm sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Duyurularda ara..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="h-10 pl-10" />
          </div>
          <Button variant="outline" className="h-10 shrink-0" onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}>
            {sortOrder === 'desc' ? <SortDesc className="h-4 w-4 mr-2" /> : <SortAsc className="h-4 w-4 mr-2" />}
            {sortOrder === 'desc' ? 'Yeniden Eskiye' : 'Eskiden Yeniye'}
          </Button>
        </div>

        {loading ? (
          <p className="text-center text-muted-foreground">Yükleniyor...</p>
        ) : filtered.length === 0 ? (
          <Card className="glass-card border-dashed"><CardContent className="p-8 text-center text-muted-foreground">Aramanızla eşleşen duyuru bulunamadı.</CardContent></Card>
        ) : (
          <div className="space-y-4">
            {filtered.map((a) => (
              <Card key={a.id} className="glass-card group relative overflow-hidden border-border/70 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg">
                <div className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-primary via-primary/60 to-accent" />
                <CardHeader className="pb-3 pl-5 sm:pl-7">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 rounded-lg bg-primary/10 p-2 text-primary">
                      <Megaphone className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <CardTitle className="break-words text-base leading-snug sm:text-lg">{a.title}</CardTitle>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span>{a.author_name || 'EconNotes'} · {formatDateTime(a.created_at)}</span>
                        {a.edited_at && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-accent/60 px-2 py-0.5">
                            <Pencil className="h-3 w-3" /> Düzenlendi
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 pl-5 sm:pl-7">
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/80">{a.content}</p>

                  {/* Attachment display */}
                  {a.attachment_url && (
                    <div className="mt-2">
                      {a.attachment_type === 'image' ? (
                        <SignedImage source={a.attachment_url} alt={a.attachment_name} className="max-h-72 max-w-full rounded-xl border border-border/70 object-contain" />
                      ) : (
                        <button type="button" onClick={() => { void openSignedNote(a.attachment_url); }} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-accent/50 text-sm hover:bg-accent transition-colors">
                          <FileIcon className="h-4 w-4 text-primary" />
                          <span>{a.attachment_name || 'Dosya'}</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/50 pt-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5"><Eye className="h-3.5 w-3.5" /> {viewCounts[a.id] || 0} görüntülenme</span>
                    <span className="inline-flex items-center gap-1.5"><MessageSquare className="h-3.5 w-3.5" /> {(comments[a.id] || []).length} etkileşim</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {isAdmin && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => handleEdit(a)}><Edit className="h-3 w-3 mr-1" /> Düzenle</Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="sm" variant="outline" className="text-destructive"><Trash2 className="h-3 w-3 mr-1" /> Sil</Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Bu duyuruyu silmek istediğinize emin misiniz?</AlertDialogTitle>
                              <AlertDialogDescription>Bu işlem geri alınamaz.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>İptal</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDelete(a.id)}>Sil</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </>
                    )}
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button size="sm" variant="ghost"><Smile className="h-3 w-3" /></Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-2" side="top">
                        <div className="grid grid-cols-5 gap-1">
                          {EMOJIS.map(e => (
                            <button key={e} onClick={() => addEmojiComment(a.id, e)} className="text-lg hover:bg-accent rounded p-1 transition-colors">{e}</button>
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>
                    <Button size="sm" variant="ghost" onClick={() => shareAnnouncement(a, 'whatsapp')} className="h-7 px-2 text-[#25D366]" title="WhatsApp">
                      <Share2 className="h-3 w-3 mr-1" /><span className="text-[10px]">WP</span>
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => shareAnnouncement(a, 'twitter')} className="h-7 px-2" title="X (Twitter)">
                      <Share2 className="h-3 w-3 mr-1" /><span className="text-[10px]">X</span>
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => shareAnnouncement(a, 'facebook')} className="h-7 px-2 text-[#1877F2]" title="Facebook">
                      <Share2 className="h-3 w-3 mr-1" /><span className="text-[10px]">FB</span>
                    </Button>
                  </div>

                  {/* Comments section */}
                  <div className="pt-2 border-t border-border/40">
                    {(comments[a.id] || []).filter(c => c.content.length <= 2).length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-2">
                        {Object.entries(
                          (comments[a.id] || []).filter(c => c.content.length <= 2).reduce((acc: Record<string, number>, c) => {
                            acc[c.content] = (acc[c.content] || 0) + 1;
                            return acc;
                          }, {})
                        ).map(([emoji, count]) => (
                          <span key={emoji} className="text-xs px-1.5 py-0.5 rounded-full bg-accent">{emoji} {count as number}</span>
                        ))}
                      </div>
                    )}

                    <Button variant="ghost" size="sm" onClick={() => setShowComments(prev => ({ ...prev, [a.id]: !prev[a.id] }))} className="text-xs">
                      <MessageSquare className="h-3 w-3 mr-1" /> {showComments[a.id] ? 'Yorumları Gizle' : `Yorumlar (${(comments[a.id] || []).filter(c => c.content.length > 2).length})`}
                    </Button>

                    {showComments[a.id] && (
                      <div className="mt-2 space-y-2">
                        {(comments[a.id] || []).filter(c => c.content.length > 2).map(c => (
                          <div key={c.id} className="flex items-start gap-2 rounded-lg border border-border/50 bg-accent/30 p-3 text-xs">
                            <span className="font-medium">{c.user_name}:</span>
                            <span className="flex-1">{c.content}</span>
                            <span className="text-muted-foreground whitespace-nowrap">{formatDateTime(c.created_at)}</span>
                          </div>
                        ))}
                        <div className="flex gap-2">
                          <Input
                            placeholder="Yorum yaz..."
                            value={newComment[a.id] || ''}
                            onChange={(e) => setNewComment(prev => ({ ...prev, [a.id]: e.target.value }))}
                            onKeyDown={(e) => { if (e.key === 'Enter') addComment(a.id); }}
                            className="text-xs h-8"
                          />
                          <Button size="sm" className="h-8" onClick={() => addComment(a.id)}>Gönder</Button>
                        </div>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
};

export default Announcements;
