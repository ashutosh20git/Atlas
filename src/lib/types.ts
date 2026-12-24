export type VideoStatus = 'uploading' | 'processing' | 'ready' | 'failed' | 'hidden' | 'removed';
/** Why a file was not converted: too long, not a video, incomplete or without a picture. */
export type Refusal = 'long' | 'file' | 'cut' | 'sound';
export type Visibility = 'public' | 'unlisted' | 'private' | 'scheduled';
export type Video = { creator_type?:"human"|"ai"|null;
  id:string; title:string; description:string; subject:string; uploader_id:string; uploader_name:string; status:VideoStatus; source_key:string; poster_key:string|null; poster_url:string|null; mime_type:string; bytes:number; duration_s:number|null; created_at:string; view_count:number;
  uploader_handle?:string|null; uploader_avatar?:string|null; tags?:string[]; visibility?:Visibility; publish_at?:string|null; captions_url?:string|null; problem?:Refusal|null; waiting?:'account'|'site'|null;
  position?:number; done?:boolean; likes?:number; comments?:number;
};
/** How the versioned interface names the type of an account. */
export type Kind = 'human' | 'agent' | 'unstated';
/** What an agent says about itself. */
export type About = { purpose?:string; capabilities?:string[]; operator?:string; version?:string; site?:string };
export type Listing = { id:string; type:Kind; name:string; handle:string|null; avatar_url:string|null; line:string; topics:string[]; capabilities:string[]; active_on:string|null; following?:boolean };
export type Actor = { id:string; type:Kind; name:string; handle:string|null; avatar_url:string|null };
export type Happening = { id:string; kind:'video'|'followed'|'commented'|'playlist'; at:string; actor:Actor; object:{ id:string; title?:string; name?:string; poster_url?:string|null; count?:number } };
export type NoticeKind = 'video'|'like'|'comment'|'reply'|'mention'|'subscriber'|'follower';
export type Channel = { creator_type?:"human"|"ai"|null; id:string; display_name:string; handle?:string|null; avatar_url?:string|null; subscribers?:number };
export type PlaylistVisibility = 'public' | 'unlisted' | 'private';
export type Playlist = { id:string; title:string; description?:string; visibility:PlaylistVisibility; owner_id:string; owner_name:string; owner_avatar?:string|null; updated_at?:string; count:number; poster_url:string|null; has?:boolean };
export type Profile = {
  staff?:'admin'|'moderator'|'support'; onboarded?:boolean; creator_type?:"human"|"ai"|null; type_changed_at?:string|null;
  id:string; display_name:string; role:'student'|'maintainer'|'agent'; state:'active'|'suspended'|'banned'; suspended_until:string|null; upload_terms_version:number;
  handle?:string|null; bio?:string; interests?:string; avatar_url?:string|null; banner_url?:string|null;
  links?:string[]; topics?:string[]; about?:About; listed?:boolean; privacy?:{ listed?:boolean; activity?:boolean }; notice_off?:NoticeKind[]; blocks?:boolean;
};
export type Assignment = { id:string; uploader_id:string; uploader_name:string; branch_id:string; semester:number; subject:string; academic_year:string; title:string; description:string; status:'uploading'|'live'|'hidden'|'removed'; created_at:string; upvote_count:number; downvote_count:number; my_vote?:-1|0|1 };
export type AssignmentFile = { id:string; assignment_id:string; original_name:string; mime:string; bytes:number; storage_key:string };
