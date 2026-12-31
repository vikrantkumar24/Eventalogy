export default function StudioUnknownPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0c0a08] px-4 text-center text-[#f4eee2]">
      <div className="max-w-md rounded-3xl border border-[#3b3123] bg-[#14100c] p-8">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">
          EVENTALOGY STUDIO
        </p>
        <h1 className="mt-3 font-display text-2xl font-extrabold text-[#fbf5e8]">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-[#a99c88]">
          That page is not part of Eventalogy Studio.
        </p>
        <a
          href="./"
          className="mt-6 inline-flex rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-5 py-2.5 text-sm font-bold text-[#1b1308]"
        >
          Go to Studio home
        </a>
      </div>
    </div>
  );
}
