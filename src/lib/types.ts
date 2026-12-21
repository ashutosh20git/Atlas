export type VideoStatus = 'uploading' | 'ready' | 'failed' | 'hidden' | 'removed';
export type Video = { id:string; title:string; description:string; subject:string; uploader_id:string; uploader_name:string; status:VideoStatus; source_key:string; poster_key:string|null; poster_url:string|null; mime_type:string; bytes:number; duration_s:number|null; created_at:string; view_count:number };
export type Profile = { id:string; display_name:string; role:'student'|'maintainer'; state:'active'|'suspended'|'banned'; suspended_until:string|null };
