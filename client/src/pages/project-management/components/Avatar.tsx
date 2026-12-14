export default function Avatar({ name, url }: { name: string; url?: string }) {
  if (url) return <img src={url} alt="" className="object-cover w-8 h-8 rounded-full shrink-0" />;
  return (
    <span className="flex items-center justify-center w-8 h-8 text-xs font-medium uppercase rounded-full bg-emerald-100 text-emerald-700 shrink-0">
      {name.charAt(0) || "?"}
    </span>
  );
}