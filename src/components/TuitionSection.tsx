import { useMemo, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import {
  ACADEMY_IMAGES,
  BATCH_SLOTS,
  COACHING_GUIDANCE_PROGRAMS,
  LEARNING_MODES,
  SCHOOL_BOARDS,
  TUITION_BANDS,
} from '../data/catalog';
import type {
  BatchSlot,
  BoardOption,
  EnrollmentPrefill,
  GradeBandId,
  LearningMode,
} from '../types/academy';
import { ResilientImage } from './ResilientImage';

interface TuitionSectionProps {
  onSelectTuition: (prefill: EnrollmentPrefill) => void;
}

export function TuitionSection({ onSelectTuition }: TuitionSectionProps) {
  const [bandId, setBandId] = useState<GradeBandId>('high');
  const [selectedGrade, setSelectedGrade] = useState<string>('Class 10');
  const [board, setBoard] = useState<Exclude<BoardOption, 'Not Applicable'>>('CBSE');
  const [subjects, setSubjects] = useState<string[]>(['Mathematics', 'Science']);
  const [batchSlot, setBatchSlot] = useState<BatchSlot>('After-School (3:30–5:30 PM)');
  const [learningMode, setLearningMode] = useState<LearningMode>('Hybrid');

  const activeBand = useMemo(
    () => TUITION_BANDS.find((b) => b.id === bandId) ?? TUITION_BANDS[0],
    [bandId]
  );

  const handleBandChange = (nextId: GradeBandId) => {
    const nextBand = TUITION_BANDS.find((b) => b.id === nextId) ?? TUITION_BANDS[0];
    setBandId(nextId);
    setSelectedGrade(nextBand.grades[nextBand.grades.length - 1]);
    setSubjects((prev) => {
      const filtered = prev.filter((s) => nextBand.availableSubjects.includes(s));
      return filtered.length > 0 ? filtered : ['Mathematics', 'Science'];
    });
  };

  const toggleSubject = (subject: string) => {
    setSubjects((prev) => {
      if (prev.includes(subject)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== subject);
      }
      if (prev.length >= 6) return prev;
      return [...prev, subject];
    });
  };

  const handleEnroll = () => {
    onSelectTuition({
      trackType: 'school_tuition',
      programId: `tuition-${selectedGrade.toLowerCase().replace(/\s+/g, '-')}`,
      programTitle: `${selectedGrade} Tuition (${board})`,
      gradeLevel: selectedGrade,
      board,
      subjects,
      preferredBatch: batchSlot,
      learningMode,
      monthlyFee: 0,
    });
  };

  return (
    <section id="tuitions" className="bg-transparent border-b border-white/45 py-16 lg:py-20">
      <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between mb-10">
          <div className="max-w-xl space-y-2.5">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
              02. School Coaching — Classes 1 to 10
            </h2>
            <p className="text-sm sm:text-base text-slate-800 leading-relaxed">
              Small-group tuitions for CBSE, ICSE, and State Board students. Pick your class and
              subjects below to reserve a batch seat.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Select school grade band"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-white/75 backdrop-blur-md p-1 border border-white/70 shadow-xs self-start lg:self-auto"
          >
            {TUITION_BANDS.map((band) => {
              const active = band.id === bandId;
              return (
                <button
                  key={band.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => handleBandChange(band.id)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-emerald-600 text-white font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {band.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
          {/* Left: Classroom image + key points */}
          <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-white/70 bg-white/75 backdrop-blur-md shadow-sm overflow-hidden">
            <div className="h-56 sm:h-64 w-full">
              <ResilientImage
                src={ACADEMY_IMAGES.schoolTuition}
                alt="Teacher explaining geometry theorems on an interactive display to school students"
                fallbackLabel="Class 1–10 Coaching"
                className="h-full w-full object-cover object-center"
              />
            </div>

            <div className="p-6 flex-1 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-emerald-700">
                  {activeBand.rangeLabel} · Max {activeBand.batchSize} Students / Batch
                </p>
                <p className="text-sm text-slate-600 leading-relaxed">{activeBand.summary}</p>
              </div>

              <ul className="space-y-2.5 border-t border-slate-200 pt-4 text-sm text-slate-700">
                {activeBand.focusPoints.map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span className="leading-snug">{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right: Simple Batch Builder */}
          <div className="lg:col-span-7 rounded-2xl border border-white/70 bg-white/78 backdrop-blur-md shadow-sm p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">Build Your Tuition Batch</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Fees are flexible and discussed directly with parents during admission.
                </p>
              </div>

              {/* Class */}
              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-700">Select Class</span>
                <div className="flex flex-wrap gap-2">
                  {activeBand.grades.map((grade) => {
                    const active = selectedGrade === grade;
                    return (
                      <button
                        key={grade}
                        type="button"
                        onClick={() => setSelectedGrade(grade)}
                        className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-emerald-50 border-emerald-600 text-emerald-800'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        {grade}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Board & Mode */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-slate-700">Board</span>
                  <div className="flex flex-wrap gap-2">
                    {SCHOOL_BOARDS.map((option) => {
                      const active = board === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setBoard(option)}
                          className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-sky-50 border-sky-600 text-sky-800'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                          }`}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-medium text-slate-700">Mode</span>
                  <div className="flex flex-wrap gap-2">
                    {LEARNING_MODES.map((mode) => {
                      const active = learningMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setLearningMode(mode)}
                          className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-indigo-50 border-indigo-600 text-indigo-800'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                          }`}
                        >
                          {mode}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Subjects */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">
                    Subjects ({subjects.length} selected)
                  </span>
                  <span className="text-slate-500">Choose 1 to 6</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {activeBand.availableSubjects.map((subject) => {
                    const checked = subjects.includes(subject);
                    return (
                      <button
                        key={subject}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => toggleSubject(subject)}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs font-medium border text-left transition-colors ${
                          checked
                            ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <span className="truncate">{subject}</span>
                        {checked && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Batch Timing */}
              <div className="space-y-2">
                <label
                  htmlFor="tuition-batch-slot"
                  className="block text-xs font-medium text-slate-700"
                >
                  Preferred Batch Timing
                </label>
                <select
                  id="tuition-batch-slot"
                  value={batchSlot}
                  onChange={(e) => setBatchSlot(e.target.value as BatchSlot)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                >
                  {BATCH_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-slate-200 pt-5">
              <div>
                <p className="text-xs text-slate-500">
                  {selectedGrade} · {board} · {subjects.length}{' '}
                  {subjects.length === 1 ? 'subject' : 'subjects'}
                </p>
                <p className="text-sm font-semibold text-slate-900 mt-0.5">
                  Flexible fee · Negotiated during admission
                </p>
              </div>

              <button
                type="button"
                onClick={handleEnroll}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
              >
                Enroll for {selectedGrade}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
        {/* Career Guidance & Development Counselling */}
        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
          {COACHING_GUIDANCE_PROGRAMS.map((program) => (
            <article
              key={program.id}
              className="rounded-2xl border border-white/70 bg-white/75 backdrop-blur-md shadow-sm p-6 flex flex-col justify-between gap-5 hover:border-emerald-300 transition-colors"
            >
              <div className="space-y-3">
                <p className="text-xs font-semibold text-emerald-700">{program.tag}</p>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">{program.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                    {program.summary}
                  </p>
                </div>
                <ul className="space-y-2 border-t border-slate-200/80 pt-3.5 text-xs sm:text-sm text-slate-700">
                  {program.highlights.map((point) => (
                    <li key={point} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="leading-snug">{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <span className="text-xs text-slate-500">Flexible / negotiable fee</span>
                <button
                  type="button"
                  onClick={() =>
                    onSelectTuition({
                      trackType: 'school_tuition',
                      programId: program.id,
                      programTitle: `${program.title} (${selectedGrade})`,
                      gradeLevel: selectedGrade,
                      board,
                      subjects: [program.subject],
                      preferredBatch: batchSlot,
                      learningMode,
                      monthlyFee: 0,
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-700 transition-colors whitespace-nowrap"
                >
                  Enroll in {program.title}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
