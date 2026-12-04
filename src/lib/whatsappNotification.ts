import { PaymentRequest } from '../types/ffa';
import { MONTHS_EN } from './formatters';

/**
 * Builds the official WhatsApp notification text ONLY for APPROVED payments.
 * Returns null for pending, rejected, or invalid records.
 */
export function buildApprovedPaymentWhatsAppMessage(req: PaymentRequest | null | undefined): string | null {
  if (!req || req.status !== 'approved') {
    return null;
  }

  const monthName = MONTHS_EN[(req.month || 1) - 1] || String(req.month);
  const formattedAmount = new Intl.NumberFormat('en-BD', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(req.amount) ? req.amount : 0);

  return [
    '🎉 Friends Forever Association',
    '✅ Payment Successfully Received!',
    `👤 Member Name: ${req.memberName}`,
    `🆔 Member ID: ${req.memberId}`,
    `💰 Payment Amount: ৳${formattedAmount}`,
    `📅 Payment Month: ${monthName}, ${req.year}`,
    `💳 Payment Method: ${req.paymentMethod}`,
    `🧾 Transaction ID: ${req.transactionId}`,
    '✅ Payment Status: APPROVED',
    'Friends Forever Association-এর তহবিলে অবদান রাখার জন্য আপনাকে ধন্যবাদ।',
    'Together in Friendship, United for Humanity',
  ].join('\n\n');
}

export function buildWhatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for restricted iframe/browser contexts
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
