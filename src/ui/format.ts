export const fileSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export const defaultName = (now = new Date()) => {
  const two = (n: number) => String(n).padStart(2, "0");
  return `Scan ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(
    now.getHours(),
  )}${two(now.getMinutes())}`;
};
