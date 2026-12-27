/** Saves a file wherever the browser is set to. */
export function saveFile(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.download = file.name;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Opens a phone's share sheet. With only the file in it, iPhones offer Save Image. */
export async function shareFile(file: File) {
  if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
  else saveFile(file);
}
