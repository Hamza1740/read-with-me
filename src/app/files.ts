/**
 * Save a file the user can keep or send (backup, word list).
 * Web: a normal download. Android/iOS app: WebViews can't download, so the file is
 * written to the app's cache and handed to the share sheet (save to Files/Drive, WhatsApp, …).
 */
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export async function saveTextFile(name: string, text: string, mime = 'application/json'): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const safe = name.replace(/[\\/:*?"<>|]/g, '_');
    const { uri } = await Filesystem.writeFile({ path: safe, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: safe, files: [uri] });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
