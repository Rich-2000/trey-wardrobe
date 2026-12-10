import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SIZE_CHART } from "@/lib/fit";

export const metadata = { title: "About" };

export default function AboutPage() {
  const letters = ["XS", "S", "M", "L", "XL", "XXL"];
  return (
    <div className="container max-w-5xl pt-6">
      <span className="rounded-full border border-ink/20 px-3 py-1 text-xs font-semibold">Our story</span>
      <h1 className="mt-5 font-display text-5xl font-bold leading-[1] tracking-tight md:text-7xl">
        Clothes that feel like confidence<span className="text-ember">.</span>
      </h1>
      <p className="mt-6 max-w-2xl text-lg text-ink-700">
        Trey Wardrobe is a contemporary label for men, women and everyone in between. We design versatile pieces that move with Accra’s pace and look sharp from morning to night:
        from breathable linens to heritage-inspired co-ords.
      </p>

      <section id="delivery" className="mt-16 grid gap-4 md:grid-cols-3">
        {[
          ["Order", "Pick your pieces and check out in seconds. Your items are reserved immediately."],
          ["Pay your way", "Send the total by mobile money (MTN, Telecel or AT) or bank transfer, with your order reference."],
          ["Receive", "Once payment is confirmed we prepare and deliver, or you pick up. Track it live."],
        ].map(([t, d], i) => (
          <div key={t} className="glass glass-sheen rounded-3xl p-6">
            <span className="font-display text-5xl font-bold text-ember">0{i + 1}</span>
            <p className="mt-3 font-display text-xl font-bold">{t}</p>
            <p className="mt-1 text-sm text-ink-500">{d}</p>
          </div>
        ))}
      </section>

      <section id="sizes" className="mt-16 rounded-[2rem] bg-surface p-6">
        <h2 className="font-display text-3xl font-bold">Size guide</h2>
        <p className="mt-1 text-sm text-ink-500">Body measurements in centimetres. Not sure? Let the Fit finder pick for you.</p>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-ink-500">
              <tr><th className="py-2">Size</th><th>Bust / chest</th><th>Waist</th><th>Hips</th></tr>
            </thead>
            <tbody className="divide-y divide-ink/5">
              {letters.map((s) => (
                <tr key={s}>
                  <td className="py-3 font-bold">{s}</td>
                  <td>{SIZE_CHART[s].bust}</td>
                  <td>{SIZE_CHART[s].waist}</td>
                  <td>{SIZE_CHART[s].hips}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Link href="/fit-finder" className="btn-ember mt-6">Find my size <ArrowRight className="h-4 w-4" /></Link>
      </section>
    </div>
  );
}
