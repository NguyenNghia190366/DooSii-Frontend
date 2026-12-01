import { useState } from 'react';

const UserAvatar = ({ src, name, className = '' }) => {
  const [imageFailed, setImageFailed] = useState(false);
  const initial = name?.trim().charAt(0).toUpperCase() || '?';

  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-indigo-100 text-indigo-700 font-bold ${className}`}>
      {initial}
      {src && !imageFailed && (
        <img
          src={src}
          alt={name ? `Ảnh đại diện của ${name}` : 'Ảnh đại diện'}
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setImageFailed(true)}
        />
      )}
    </span>
  );
};

export default UserAvatar;
