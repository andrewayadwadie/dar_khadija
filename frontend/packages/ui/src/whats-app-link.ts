/**
 * Opens a chat with an international number, with `text` ready to be sent. Never put a name or a phone in it.
 * In a file of its own, because pages drawn on the server need it too.
 */
export const whatsAppLink = (phone: string, text?: string) =>
  `https://wa.me/${phone.replace(/\D/g, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
