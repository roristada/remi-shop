"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dices, Loader2, MailWarning } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { runWithToast } from "@/components/admin/form-controls";
import { drawGiveawayWinners, remindGiveawayWinners, setEntryDisqualified } from "@/lib/giveaways/admin-actions";

/** "Draw winners" / "redraw" with a confirmation; the server re-checks the phase and open slots. */
export function DrawButton({
  id,
  redraw,
  slots,
  candidates,
  claimDays,
}: {
  id: string;
  redraw: boolean;
  slots: number;
  candidates: number;
  claimDays: number;
}) {
  const router = useRouter();
  return (
    <ConfirmDialog
      title={redraw ? "สุ่มผู้โชคดีแทนคนที่หมดเวลา?" : "สุ่มผู้โชคดี?"}
      description={
        <>
          <p>
            จะสุ่ม {Math.min(slots, candidates)} คนจากผู้ลงทะเบียนที่ยังไม่ได้รางวัลและไม่ถูกตัดสิทธิ์ {candidates} คน
            {slots > candidates && ` (ผู้ลงทะเบียนไม่พอ รางวัลจะเหลือ ${slots - candidates} รางวัล)`}
          </p>
          <p>ผู้ได้รับรางวัลจะได้รับแจ้งเตือนบนเว็บและทางอีเมล และต้องกดยืนยันรับภายใน {claimDays} วัน ผลการสุ่มแก้ไขไม่ได้</p>
        </>
      }
      confirmLabel={redraw ? "สุ่มแทน" : "สุ่มเลย"}
      onConfirm={async () => {
        if (!(await runWithToast(() => drawGiveawayWinners(id)))) return false;
        router.refresh();
      }}
      trigger={
        <Button className="h-10 rounded-full px-5" disabled={slots === 0 || candidates === 0}>
          <Dices aria-hidden /> {redraw ? `สุ่มแทน (${slots} รางวัล)` : "สุ่มผู้โชคดี"}
        </Button>
      }
    />
  );
}

/**
 * Emails a reminder to every winner who still has to claim. The server skips anyone emailed in the
 * last 12 hours or already at the email cap, and reports how many were sent.
 */
export function RemindWinnersButton({ id, pending }: { id: string; pending: number }) {
  const router = useRouter();
  return (
    <ConfirmDialog
      title="ส่งอีเมลเตือนผู้ชนะที่ยังไม่กดรับ?"
      description={
        <>
          <p>จะส่งอีเมลเตือนถึงผู้ชนะที่ยังไม่กดรับรางวัล {pending} คน พร้อมลิงก์ไปหน้ากิจกรรมและเวลาหมดเขต</p>
          <p>ผู้ชนะแต่ละคนได้อีเมลรวมไม่เกิน 3 ฉบับ (รวมฉบับแจ้งตอนสุ่ม) และเว้นอย่างน้อย 12 ชั่วโมงต่อฉบับ</p>
        </>
      }
      confirmLabel="ส่งอีเมล"
      onConfirm={async () => {
        if (!(await runWithToast(() => remindGiveawayWinners(id)))) return false;
        router.refresh();
      }}
      trigger={
        <Button variant="outline" className="h-10 rounded-full px-5">
          <MailWarning aria-hidden /> ส่งอีเมลเตือน ({pending} คน)
        </Button>
      }
    />
  );
}

export function DisqualifyToggle({ entryId, disqualified, name }: { entryId: string; disqualified: boolean; name: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={disqualified ? "rounded-full" : "rounded-full text-destructive"}
      disabled={pending}
      aria-label={`${disqualified ? "คืนสิทธิ์" : "ตัดสิทธิ์"} ${name}`}
      onClick={() =>
        startTransition(async () => {
          if (await runWithToast(() => setEntryDisqualified(entryId, !disqualified))) router.refresh();
        })
      }
    >
      {pending && <Loader2 className="animate-spin" aria-hidden />}
      {disqualified ? "คืนสิทธิ์" : "ตัดสิทธิ์"}
    </Button>
  );
}
