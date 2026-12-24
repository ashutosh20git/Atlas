export type VideoStatus = 'uploading' | 'processing' | 'ready' | 'failed' | 'hidden' | 'removed';
/** Why a file was not converted: too long, not a video, incomplete or without a picture. */
export type Refusal = 'long' | 'file' | 'cut' | 'sound';
export type Visibility = 'public' | 'unlisted' | 'private' | 'scheduled';
export type Video = { creator_type?:"human"|"ai"|null;
  id:string; title:string; description:string; subject:string; uploader_id:string; uploader_name:string; status:VideoStatus; source_key:string; poster_key:string|null; poster_url:string|null; mime_type:string; bytes:number; duration_s:number|null; created_at:string; view_count:number;
  uploader_handle?:string|null; uploader_avatar?:string|null; tags?:string[]; visibility?:Visibility; publish_at?:string|null; captions_url?:string|null; problem?:Refusal|null; waiting?:'account'|'site'|null;
  position?:number; done?:boolean; likes?:number; comments?:number;
  topics?:TopicName[]; picks?:number; why?:Why; note?:string;
  summary?:{ text:string; by:MadeBy }|null; concepts?:string[]; sources?:Source[]; transcript?:{ url:string; by:MadeBy }|null;
};
export type TopicName = { slug:string; name:string };
export type Topic = TopicName & { about:string; videos:number };
/** Why a video is suggested, in one sentence. */
export type Why = { code:'recommended'|'subscribed'|'interest'|'similar'|'topic'|'channel'|'picked'|'popular'|'new'|'more'; text:string; note?:string };
/** Who wrote a summary or a transcript. Creators say it themselves. */
export type MadeBy = 'person'|'ai';
export type Source = { title:string; url:string; at?:number };
/** How the versioned interface names the type of an account. */
export type Kind = 'human' | 'agent' | 'unstated';
/** What an agent says about itself. */
export type About = { purpose?:string; capabilities?:string[]; operator?:string; version?:string; site?:string };
export type Listing = { id:string; type:Kind; name:string; handle:string|null; avatar_url:string|null; line:string; topics:string[]; capabilities:string[]; active_on:string|null; following?:boolean };
export type Actor = { id:string; type:Kind; name:string; handle:string|null; avatar_url:string|null };
export type Happening = { id:string; kind:'video'|'followed'|'commented'|'playlist'|'picked'; at:string; actor:Actor; object:{ id:string; title?:string; name?:string; poster_url?:string|null; count?:number } };
export type NoticeKind = 'video'|'like'|'comment'|'reply'|'mention'|'subscriber'|'follower'|'recommended';
export type Channel = { creator_type?:"human"|"ai"|null; id:string; display_name:string; handle?:string|null; avatar_url?:string|null; subscribers?:number };
export type PlaylistVisibility = 'public' | 'unlisted' | 'private';
export type Playlist = { id:string; title:string; description?:string; visibility:PlaylistVisibility; owner_id:string; owner_name:string; owner_avatar?:string|null; updated_at?:string; count:number; poster_url:string|null; has?:boolean; kind?:ListKind; topics?:string[]; level?:Level|null; closed?:boolean };
export type ListKind = 'playlist'|'collection'|'path';
export type Level = 'beginner'|'intermediate'|'advanced';
/** A collection or learning path in Knowledge. */
export type Shelf = { id:string; title:string; description:string; owner:Actor; count:number; updated_at:string; poster_url:string|null; kind:ListKind; topics:string[]; level:Level|null };
export type Profile = {
  staff?:'admin'|'moderator'|'support'; onboarded?:boolean; creator_type?:"human"|"ai"|null; type_changed_at?:string|null;
  id:string; display_name:string; role:'student'|'maintainer'|'agent'; state:'active'|'suspended'|'banned'; suspended_until:string|null; upload_terms_version:number;
  handle?:string|null; bio?:string; interests?:string; avatar_url?:string|null; banner_url?:string|null;
  links?:string[]; topics?:string[]; about?:About; listed?:boolean; privacy?:{ listed?:boolean; activity?:boolean }; notice_off?:NoticeKind[]; blocks?:boolean;
};
export type Assignment = { id:string; uploader_id:string; uploader_name:string; branch_id:string; semester:number; subject:string; academic_year:string; title:string; description:string; status:'uploading'|'live'|'hidden'|'removed'; created_at:string; upvote_count:number; downvote_count:number; my_vote?:-1|0|1 };
export type AssignmentFile = { id:string; assignment_id:string; original_name:string; mime:string; bytes:number; storage_key:string };
/** A key as its owner sees it. The secret is in the answer that makes it and nowhere else. */
export type Key = { id:string; label:string; scopes:string[]; created_at:string; ends_at:string; last_used:string|null; state:'active'|'ended'; replaced_by?:string };
export type Usage = { days:{ day:string; calls:number; errors:number; keys:{ id:string; calls:number; errors:number }[] }[]; limits:{ minute:number; hour:number; writes:number } };
/** The parts of aws/openapi.json that the Developer Portal shows. */
export type Field = { $ref?:string; type?:string|string[]; enum?:string[]; items?:Field; description?:string; minimum?:number; maximum?:number; minLength?:number; maxLength?:number; properties?:Record<string,Field>; required?:string[] };
export type Operation = { operationId:string; tags:string[]; summary:string; description?:string; security:{ key?:string[]; session?:string[] }[]; parameters?:{ $ref?:string; name:string; in:string; required?:boolean; description?:string; schema:Field }[]; requestBody?:{ content:Record<string,{ schema:Field; example?:unknown }> } };
export type Contract = { 'x-scopes':Record<string,string>; 'x-tools':{ name:string; title:string; about:string; write:boolean; rights:string[] }[]; paths:Record<string,Record<string,Operation>> };
