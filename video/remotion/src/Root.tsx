import { Composition } from "remotion";
import { CORTO, FPS, LARGO, Pelicula, plan as planV2 } from "./v2/Pelicula";

const dur = (d: typeof LARGO) => Math.round(planV2(d).total * FPS);

// V2-Largo es el video de la portada (aprobado 2026-12-09, voz 11f).
// Las versiones corta y vertical son para redes: todavía con la voz anterior (ver ../README.md).
export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="V2-Largo" component={Pelicula} defaultProps={{ defs: LARGO, vertical: false }} durationInFrames={dur(LARGO)} fps={FPS} width={1920} height={1080} />
    <Composition id="V2-Largo-SinLetras" component={Pelicula} defaultProps={{ defs: LARGO, vertical: false, sinLetras: true }} durationInFrames={dur(LARGO)} fps={FPS} width={1920} height={1080} />
    <Composition id="V2-Largo-Vertical" component={Pelicula} defaultProps={{ defs: LARGO, vertical: true }} durationInFrames={dur(LARGO)} fps={FPS} width={1080} height={1920} />
    <Composition id="V2-Corto" component={Pelicula} defaultProps={{ defs: CORTO, vertical: false }} durationInFrames={dur(CORTO)} fps={FPS} width={1920} height={1080} />
    <Composition id="V2-Corto-Vertical" component={Pelicula} defaultProps={{ defs: CORTO, vertical: true }} durationInFrames={dur(CORTO)} fps={FPS} width={1080} height={1920} />
  </>
);
