import type {ReactNode} from "react";
import "./PageHeader.css";
export default function PageHeader({title,description,actions,id,className=""}:{title:string;description?:string;actions?:ReactNode;id?:string;className?:string}){
 return <header className={"ls-page-header "+className}><div className="ls-page-header-copy"><h1 id={id}>{title}</h1>{description&&<p>{description}</p>}</div>{actions&&<div className="ls-page-header-actions">{actions}</div>}</header>;
}
