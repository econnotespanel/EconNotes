import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: {
      invoke: vi.fn(),
    },
  },
}));

import { supabase } from '@/integrations/supabase/client';
import { requestNoteFileUrl } from '@/lib/storageUrl';

const invoke = vi.mocked(supabase.functions.invoke);

describe('requestNoteFileUrl', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requests a server-authorized file URL for the requested note and mode', async () => {
    invoke.mockResolvedValue({
      data: { signedUrl: 'https://storage.example/signed-file' },
      error: null,
    } as never);

    await expect(requestNoteFileUrl('note-id', 'download')).resolves.toEqual({
      signedUrl: 'https://storage.example/signed-file',
      error: null,
    });
    expect(invoke).toHaveBeenCalledWith('download-note', {
      body: { noteId: 'note-id', mode: 'download' },
    });
  });

  it('returns the server rejection without exposing a signed URL', async () => {
    const response = new Response(JSON.stringify({ error: 'İndirme hakkınız doldu.' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
    invoke.mockResolvedValue({
      data: null,
      error: { message: 'Function returned an error', context: response },
    } as never);

    await expect(requestNoteFileUrl('note-id', 'download')).resolves.toEqual({
      signedUrl: null,
      error: 'İndirme hakkınız doldu.',
    });
  });
});
