import { Hero } from "@/components/home/hero";
import { CounterBand } from "@/components/home/counter-band";
import { AreasSection } from "@/components/home/areas-section";
import { MapaBrasil } from "@/components/home/mapa-brasil";
import { SimuladorTeaser } from "@/components/home/simulador-teaser";
import { ClosingCTA } from "@/components/home/closing-cta";

/**
 * Home — promessa (Hero) → prova (números reais) → o que fazemos (Áreas)
 * → onde atuamos (Mapa do Brasil, reativado a pedido da direção em 26/12)
 * → convite (Simulador) → fechamento (CTA).
 * Demais seções antigas (Stat95, Método, WhyNomos, Foto, Manifesto)
 * permanecem em components/home/ caso a direção queira reativar.
 */
export default function HomePage() {
  return (
    <>
      <Hero />
      <CounterBand />
      <AreasSection />
      <MapaBrasil />
      <SimuladorTeaser />
      <ClosingCTA />
    </>
  );
}
