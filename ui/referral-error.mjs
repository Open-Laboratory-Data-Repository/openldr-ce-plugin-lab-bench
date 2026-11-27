// The CE worker can reject the whole broker call before the plugin sees a response.
export function referralError(message) {
  if (/\b(fetch failed|failed to fetch)\b/i.test(message)) {
    return "Could not connect securely to the hub. Check the connection and certificate, then choose Check now or Export dispatch file.";
  }
  return message;
}
