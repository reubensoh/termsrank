// Telegram is not read again, from its page or from pasted text, until the lawyer answers on its scraping clause.
export const leftOut = (url: string) => /(^|\.)(telegram\.(org|me)|t\.me)$/i.test(new URL(url).hostname.replace(/\.$/, ""));
