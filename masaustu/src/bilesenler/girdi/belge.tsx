import { MetinBelgesi } from '../BelgeEditoru';
import type { GirdiOzellikleri as G } from './tur';
export const Belge = ({ alan, deger, koy }: G) => <MetinBelgesi ad={alan} deger={deger ?? ''} koy={koy} />;
