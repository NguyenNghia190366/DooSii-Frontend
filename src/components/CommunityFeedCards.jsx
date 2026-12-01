import { Link } from 'react-router-dom';
import CommunityPostMedia, { CommunityPostContent } from './CommunityPostMedia';
import CommunityInteractions from './CommunityInteractions';

export default function CommunityFeedCards({ posts, returnPath, point }) {
  return <div className="denim-community-grid grid items-start gap-5">{posts.map(post => <article key={post.key} className="denim-community-card space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
    <CommunityPostContent post={post} />
    <CommunityPostMedia post={post} compact />
    <Link className="denim-community-detail inline-block font-semibold text-indigo-700 underline" to={post.path} state={{ from: returnPath, point }}>Xem chi tiết{post.media.length > 1 ? ` · ${post.media.length} ảnh/video` : ''}</Link>
    <CommunityInteractions post={post} />
  </article>)}</div>;
}
