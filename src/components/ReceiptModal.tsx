import React from 'react';
import { Printer, X, CheckCircle2 } from 'lucide-react';
import { Deposit } from '../types/ffa';
import { FFALogo } from './FFALogo';
import { formatBDT, formatDhakaDateTime, MONTHS_SHORT_EN } from '../lib/formatters';

interface ReceiptModalProps {
  deposit: Deposit;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ deposit, onClose }) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-xl">
        <div className="bg-[#075B43] text-white px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FFALogo size={38} variant="light" />
            <div>
              <h3 className="font-display text-base font-bold">Friends Forever Association</h3>
              <p className="text-[11px] text-[#D9B65B]">Official Digital Contribution Receipt</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 no-print">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-[#075B43]/10 pb-4">
            <div>
              <p className="text-xs text-[#172D25]/60">Receipt / Deposit ID</p>
              <p className="font-mono-num text-sm font-bold text-[#075B43]">{deposit.depositId}</p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#075B43]">
              <CheckCircle2 className="w-4 h-4" />
              {deposit.status.toUpperCase()}
            </div>
          </div>

          <div className="bg-[#F3F7F4] rounded-xl p-4 text-center">
            <p className="text-xs text-[#172D25]/65">Verified Contribution Amount</p>
            <p className="font-mono-num text-3xl font-extrabold text-[#075B43] mt-1 tabular-nums">
              {formatBDT(deposit.amount)}
            </p>
          </div>

          <dl className="space-y-2.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-[#172D25]/65">Member</dt>
              <dd className="font-semibold text-[#172D25]">
                {deposit.memberName} ({deposit.memberId})
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#172D25]/65">Contribution Type</dt>
              <dd className="font-medium text-[#172D25]">{deposit.type}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#172D25]/65">Period</dt>
              <dd className="font-medium text-[#172D25]">
                {MONTHS_SHORT_EN[deposit.month - 1]} {deposit.year}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#172D25]/65">Payment Method</dt>
              <dd className="font-medium text-[#172D25]">{deposit.paymentMethod}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#172D25]/65">Transaction ID</dt>
              <dd className="font-mono-num font-semibold text-[#172D25]">{deposit.transactionId}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#172D25]/65">Verified & Approved By</dt>
              <dd className="font-medium text-[#172D25]">{deposit.approvedByName}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#172D25]/65">Approval Time (Dhaka)</dt>
              <dd className="text-xs text-[#172D25]/80">
                {formatDhakaDateTime(deposit.approvedAt || deposit.createdAt)}
              </dd>
            </div>
          </dl>

          <div className="pt-4 border-t border-[#075B43]/10 flex items-center justify-between gap-3 no-print">
            <p className="text-[11px] text-[#172D25]/60">
              Together in Friendship, United for Humanity · SSC Batch 2017
            </p>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#075B43] text-white text-xs font-semibold hover:bg-[#15966B] whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Print Receipt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
