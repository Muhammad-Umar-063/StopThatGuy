import {startChaseApp} from '../../../../apps/client/src/bootstrap/app.ts';
import {transportWorld,transportTuning} from './fixture.ts';
window.chaseApp=startChaseApp({world:transportWorld(__T026_LIFT__),tuning:transportTuning,endpoint:'http://127.0.0.1:2626',acceptanceLabel:'Acceptance arena · real server transport · fixture layout'});
