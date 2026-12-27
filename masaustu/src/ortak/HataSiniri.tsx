import { Component, type ReactNode } from 'react';
/** Bir bileşen çizilemezse yalnız o alan hata gösterir; masaüstü ayakta kalır. */
export class HataSiniri extends Component<{ children: ReactNode }, { hata: Error | null }> {
  state = { hata: null as Error | null };
  static getDerivedStateFromError(hata: Error) { return { hata }; }
  render() { return this.state.hata ? <div className="not hata" role="alert">Bu bölüm gösterilemedi: {this.state.hata.message}</div> : this.props.children; }
}
