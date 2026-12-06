import { ArrowRight } from 'lucide-react';
import { ACADEMY_IMAGES, HERO_METRICS } from '../data/catalog';
import { ResilientImage } from './ResilientImage';

interface HeroSectionProps {
  onEnrollClick: () => void;
  onExploreProgramming: () => void;
}

export function HeroSection({
  onEnrollClick,
  onExploreProgramming,
}: HeroSectionProps) {
  return (
    <section id="top" className="bg-transparent border-b border-white/45">
      <div className="w-full px-4 sm:px-6 py-14 lg:px-10 xl:px-12 lg:py-20">
        {/* Clean 2-column split */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
          <div className="flex flex-col justify-center gap-6 lg:col-span-6 lg:pr-4">
            <p className="text-sm font-semibold text-sky-800">
              Software Training &amp; School Coaching · Online &amp; In-Center
            </p>

            <h1 className="text-[clamp(2.2rem,3.8vw,3.4rem)] font-bold leading-[1.1] tracking-tight text-slate-950">
              Learn coding and excel from{' '}
              <span className="text-sky-700">Class 1 to 10.</span>
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-slate-800">
              Practical programming batches in Python, Java, C++, and React alongside focused
              CBSE, ICSE, and State Board tuitions. Small batches, personal attention, and
              flexible negotiable fees.
            </p>

            <div className="flex flex-wrap items-center gap-5 pt-2">
              <button
                type="button"
                onClick={onEnrollClick}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
              >
                Enroll a Student
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onExploreProgramming}
                className="text-sm font-medium text-slate-700 hover:text-sky-700 transition-colors underline underline-offset-8 decoration-slate-300 hover:decoration-sky-500 whitespace-nowrap shrink-0 py-2"
              >
                Explore courses &amp; batches
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-72 sm:h-96 lg:h-full lg:min-h-[400px] xl:min-h-[450px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
              <ResilientImage
                src={ACADEMY_IMAGES.hero}
                alt="Students collaborating on software programming laptops inside the Skill Blog Academy studio"
                fallbackLabel="Software Training Lab"
                className="h-full w-full object-cover object-center"
              />
            </div>
          </div>
        </div>

        {/* Simple full-width 4-column metric row */}
        <div className="mt-14 grid grid-cols-2 gap-6 rounded-2xl border border-white/65 bg-white/68 backdrop-blur-md p-6 sm:p-8 shadow-sm lg:grid-cols-4">
          {HERO_METRICS.map((item) => (
            <div key={item.label} className="space-y-1">
              <p className="font-[family-name:var(--font-mono)] text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {item.value}
              </p>
              <p className="text-sm font-medium text-slate-800">{item.label}</p>
              <p className="text-xs text-slate-600">{item.context}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
