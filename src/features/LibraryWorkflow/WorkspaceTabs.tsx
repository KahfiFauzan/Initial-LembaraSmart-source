export type WorkspaceTab = {id:string;label:string};
export default function WorkspaceTabs({tabs,current,onChange}:{tabs:WorkspaceTab[];current:string;onChange:(id:string)=>void}){
  return <nav className="ls-workspace-tabs" aria-label="Bagian dashboard">
    {tabs.map(tab=><button key={tab.id} type="button" aria-pressed={current===tab.id} onClick={()=>onChange(tab.id)}>{tab.label}</button>)}
  </nav>;
}
