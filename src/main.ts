import { bootGame } from './boot';
import { paintBootLabel } from './bootScreen';
import { initMobileLandscape } from './mobile-landscape';
import { GameRuntime, setRuntime } from './runtime';
import { bindSoundKind } from './soundVolume';

paintBootLabel();
initMobileLandscape();
setRuntime(new GameRuntime('battle'));
bindSoundKind('battle');
bootGame();
