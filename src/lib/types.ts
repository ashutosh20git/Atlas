export type VideoStatus = 'uploading' | 'ready' | 'failed' | 'hidden' | 'removed';
export type Video = { id:string; title:string; description:string; subject:string; uploader_id:string; uploader_name:string; status:VideoStatus; source_key:string; poster_key:string|null; poster_url:string|null; mime_type:string; bytes:number; duration_s:number|null; created_at:string; view_count:number };
export type Profile = { id:string; display_name:string; role:'student'|'maintainer'; state:'active'|'suspended'|'banned'; suspended_until:string|null };
export type Assignment = { id:string; uploader_id:string; uploader_name:string; branch_id:string; semester:number; subject:string; academic_year:string; title:string; description:string; status:'uploading'|'live'|'hidden'|'removed'; created_at:string; upvote_count:number; downvote_count:number; my_vote?:-1|0|1 };
export type AssignmentFile = { id:string; assignment_id:string; original_name:string; mime:string; bytes:number; storage_key:string };
