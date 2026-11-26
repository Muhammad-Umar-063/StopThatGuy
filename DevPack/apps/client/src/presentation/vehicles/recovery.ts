import type { ServerSnapshot, UiViewModel } from '@stopthatguy/shared';

/** Retained rendering state is never input authority. No transport/socket or timer ownership. */
export class RecoverySceneState {
  private retained: ServerSnapshot | null = null;
  private waitingForResume = false;
  private local: UiViewModel['localPlayer'] = null;
  update(snapshot: ServerSnapshot | null, view: UiViewModel) {
    if(view.connection.state==='reconnecting')this.waitingForResume=true;
    const local=snapshot?.players.find(p=>p.id===view.localPlayer?.id);
    const authoritative=view.connection.state==='connected'&&!!snapshot&&!!local;
    const recovering=view.connection.state==='reconnecting'||(this.waitingForResume&&view.connection.state==='connected'&&!authoritative);
    if(authoritative){this.retained=snapshot;this.local=view.localPlayer;this.waitingForResume=false;}
    else if(!recovering)this.reset();
    const shown=snapshot??(recovering?this.retained:null);
    const sceneView=recovering&&!view.localPlayer?{...view,localPlayer:this.local}:view;
    const phase=shown?.match.phase??view.phase;
    return {snapshot:shown,view:sceneView,recovering,
      playing:!!shown&&phase!=='lobby'&&phase!=='closed'&&(authoritative||recovering),
      inputReady:authoritative&&local.connection==='connected'&&local.participation==='active'&&snapshot.match.phase==='chase'&&!view.localPlayer?.stunned};
  }
  reset(){this.retained=null;this.local=null;this.waitingForResume=false;}
}
