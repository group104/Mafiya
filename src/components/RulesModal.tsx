import { X } from 'lucide-react';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

const ROLE_TABLE = [
  { players: '6–7', mafia: '1', doctor: '1', citizen: '4–5' },
  { players: '8–11', mafia: '2', doctor: '1', citizen: '5–8' },
  { players: '12–16', mafia: '3', doctor: '1', citizen: '8–12' },
];

export function RulesModal({ open, onClose }: RulesModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-t-2xl border border-white/10 bg-[#0D1426] p-5 sm:rounded-2xl noir-scrollbar"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-3">
          <h2 id="rules-title" className="font-display text-2xl font-bold text-[#F4EFE3]">
            O‘yin qoidalari
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-12 w-12 items-center justify-center rounded-xl text-[#A2AEC6] hover:bg-white/5 hover:text-[#F4EFE3]"
            aria-label="Yopish"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-5 text-sm leading-relaxed text-[#D4D9E6]">
          <section>
            <h3 className="font-semibold text-[#F4EFE3]">Rollar (faqat 3 ta)</h3>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[#8894B0]">
                    <th className="py-2 pr-2 font-medium">O‘yinchilar</th>
                    <th className="py-2 pr-2 font-medium">Mafiya</th>
                    <th className="py-2 pr-2 font-medium">Shifokor</th>
                    <th className="py-2 font-medium">Aholi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 font-mono-num text-[#ECE7DB]">
                  {ROLE_TABLE.map((row) => (
                    <tr key={row.players}>
                      <td className="py-2 pr-2">{row.players}</td>
                      <td className="py-2 pr-2 text-[#F06B74]">{row.mafia}</td>
                      <td className="py-2 pr-2 text-[#E3C373]">{row.doctor}</td>
                      <td className="py-2">{row.citizen}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h3 className="font-semibold text-[#F4EFE3]">Tartib va vaqtlar</h3>
            <p className="mt-1 text-[#A2AEC6]">
              Rol (10 s) · Tun (30 s) · Natija (5 s) · Muhokama (90 s) · Ovoz (20 s)
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-semibold text-[#F4EFE3]">Asosiy qoidalar</h3>
            <p className="text-[#A2AEC6]">
              Mafiya tunda bir kishini tanlaydi; ovoz bo‘linsa, tanlanganlardan biri tasodifiy olinadi.
            </p>
            <p className="text-[#A2AEC6]">
              Shifokor bir odamni ketma-ket davolay olmaydi va o‘zini faqat bir marta davolaydi.
            </p>
            <p className="text-[#A2AEC6]">
              Kunduzi ovoz teng bo‘lsa hech kim chiqmaydi.
            </p>
            <p className="text-[#A2AEC6]">
              Tunda faqat mafiya chati ishlaydi. O‘lganlar yoza olmaydi, faqat kuzatadi.
            </p>
            <p className="text-[#A2AEC6]">
              Mafiya qolmasa aholi yutadi; mafiya soni qolganlarga tenglashsa mafiya yutadi.
            </p>
          </section>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 h-12 w-full rounded-xl bg-[#D4AF55] text-sm font-semibold text-[#060913] transition hover:bg-[#E3C373]"
        >
          Tushunarli
        </button>
      </div>
    </div>
  );
}
