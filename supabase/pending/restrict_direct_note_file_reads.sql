-- APPLY TOGETHER WITH THE FRONTEND RELEASE THAT OPENS OTHER USERS' NOTES ONLY VIA download-note.
-- Removes the branch that let any approved member sign approved, unpassworded note files
-- directly (bypassing the server-side download quota). Owner, admin, messages,
-- study-reports and announcement attachments keep their access.
DROP POLICY IF EXISTS "Notes files authenticated scoped read" ON storage.objects;
CREATE POLICY "Notes files authenticated scoped read"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'notes'
  AND (
    public.is_admin(auth.uid())
    OR (storage.foldername(name))[1] = auth.uid()::text
    OR (
      (storage.foldername(name))[1] = ANY (ARRAY['messages','study-reports'])
      AND (storage.foldername(name))[2] = auth.uid()::text
    )
    OR (
      (storage.foldername(name))[1] = 'messages'
      AND EXISTS (
        SELECT 1 FROM public.messages m
        WHERE m.receiver_id = auth.uid()
          AND m.sender_id::text = (storage.foldername(objects.name))[2]
          AND position(objects.name in m.content) > 0
      )
    )
    OR (
      EXISTS (SELECT 1 FROM public.member_directory md WHERE md.user_id = auth.uid())
      AND (storage.foldername(name))[1] = 'announcements'
      AND EXISTS (
        SELECT 1 FROM public.announcements a
        WHERE a.attachment_url = objects.name OR a.attachment_url LIKE '%/' || objects.name
      )
    )
  )
);
