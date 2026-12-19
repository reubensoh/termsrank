// Sites whose documents we do not read for now, from the page or from pasted text.
export const leftOut = (url: string) => /(^|\.)(telegram\.(org|me)|t\.me)$/i.test(new URL(url).hostname.replace(/\.$/, ""));
