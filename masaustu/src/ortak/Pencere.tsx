/** Radix Dialog üzerine ortak pencere. Odak tuzağı, Esc ve ekran okuyucu bağları Radix'ten gelir. */
import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import type { ReactNode } from 'react';

export function Pencere({ acik, kapat, baslik, aciklama, en = 640, children }: { acik: boolean; kapat: () => void; baslik: string; aciklama?: string; en?: number; children: ReactNode }) {
  return (
    <Dialog.Root open={acik} onOpenChange={(a) => { if (!a) kapat(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="perde" />
        <Dialog.Content className="pencere" style={{ '--pencere-en': `${en}px` } as any} {...(aciklama ? {} : { 'aria-describedby': undefined })}>
          <header><Dialog.Title asChild><h2>{baslik}</h2></Dialog.Title><Dialog.Close asChild><button type="button" className="dugme simge kapat-dugmesi" aria-label="Pencereyi kapat"><X /></button></Dialog.Close></header>
          <div className="icerik">{aciklama && <Dialog.Description className="sessiz">{aciklama}</Dialog.Description>}{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
