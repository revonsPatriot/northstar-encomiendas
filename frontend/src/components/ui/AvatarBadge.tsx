interface AvatarBadgeProps {
  name: string;
  avatarUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

function getInitials(fullName: string): string {
  return (
    fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || 'NS'
  );
}

export default function AvatarBadge({
  name,
  avatarUrl,
  size = 'md',
  className = '',
}: AvatarBadgeProps) {
  const dims =
    size === 'sm'
      ? 'h-9 w-9 text-xs'
      : size === 'lg'
        ? 'h-20 w-20 text-2xl'
        : 'h-12 w-12 text-sm';

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={`Foto de perfil de ${name}`}
        className={`${dims} shrink-0 rounded-full border-2 border-[#0077ff] object-cover shadow-md transition-transform duration-300 hover:scale-105 ${className}`}
      />
    );
  }

  return (
    <span
      className={`${dims} inline-flex shrink-0 items-center justify-center rounded-full border-2 border-[#94a3b8]/60 bg-gradient-to-br from-[#0077ff] to-[#64748b] font-black uppercase text-white shadow-md ${className}`}
      aria-label={`Avatar de ${name}`}
    >
      {getInitials(name)}
    </span>
  );
}
