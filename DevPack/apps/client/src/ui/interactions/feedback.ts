import type { TransportFeedback } from '../../presentation/vehicles/feedback.js';

/** Read-only business variant of HUD feedback; same model for keyboard and touch. */
export function mountTransportFeedback(root: HTMLElement) {
  root.innerHTML = `<section class="transport-board" aria-label="Transport interaction">
    <span class="transport-eyebrow">Transport</span><h2 id="transport-title"></h2>
    <p id="transport-detail"></p><p id="transport-hint"></p>
    <progress id="transport-progress" max="1" aria-label="Borrowing exchange progress" aria-live="off" hidden></progress>
    <p class="touch-sr" role="status" aria-live="polite" aria-atomic="true" id="transport-announcement"></p>
  </section>`;
  const title=root.querySelector<HTMLElement>('#transport-title')!, detail=root.querySelector<HTMLElement>('#transport-detail')!;
  const hint=root.querySelector<HTMLElement>('#transport-hint')!, progress=root.querySelector<HTMLProgressElement>('#transport-progress')!;
  const announcement=root.querySelector<HTMLElement>('#transport-announcement')!;
  let key='',timer:ReturnType<typeof setTimeout>|undefined,disposed=false;
  const write=(node:HTMLElement,value:string)=>{if(node.textContent!==value)node.textContent=value;};
  return {
    update(model:TransportFeedback,touch:boolean,visible:boolean) {
      if(disposed)return;
      root.hidden=!visible;root.dataset.state=model.state;
      if(model.state==='reconnecting'){title.setAttribute('role','status');title.setAttribute('aria-live','polite');}
      else {title.removeAttribute('role');title.removeAttribute('aria-live');}
      write(title,model.title);write(detail,model.detail);write(hint,model.hint?`${touch?'Tap':'E ·'} ${model.hint}`:'');
      hint.hidden=!model.hint;progress.hidden=model.progress===null;progress.value=model.progress??0;
      if(model.announcementKey!==key){
        key=model.announcementKey;clearTimeout(timer);write(announcement,'');
        if(visible&&model.announcement&&model.state!=='reconnecting')timer=setTimeout(()=>{if(!disposed&&!root.hidden)write(announcement,model.announcement);},150);
      }
    },
    dispose(){if(disposed)return;disposed=true;clearTimeout(timer);root.replaceChildren();root.hidden=true;},
  };
}
