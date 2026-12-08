import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Globe2,
  GraduationCap,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  ApplicationSubmission,
  Opportunity,
  RecruitmentStage,
  SystemSettings,
} from '../types.ts';
import {
  ABOUT_CLASSROOM_PATH,
  HERO_NYC_PATH,
  PROCESS_OFFICE_PATH,
} from '../data/defaults.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { apiRequest } from '../lib/api.ts';

interface PublicWebsiteProps {
  opportunities: Opportunity[];
  stages: RecruitmentStage[];
  settings: SystemSettings;
  onOpenLogin: (defaultTab: 'APPLICANT' | 'ADMIN') => void;
  onApplicationSubmitted?: () => void;
}

const FAQS = [
  {
    q: 'Who can apply through Smart Teach Consultancy?',
    a: 'Qualified and experienced educators holding a recognized Bachelor’s degree or higher, valid home-country teaching credentials, strong English fluency, and at least 2 years of full-time classroom experience in high-need subjects.',
  },
  {
    q: 'Does Smart Teach Consultancy collect payments or process visa forms on this website?',
    a: 'No. This platform manages your recruitment timeline, documents, agreements, and status records. All third-party fees (such as SPANTRAN evaluation, sponsor fees, Visa MRV, and SEVIS fees) and external forms (DS-2019, DS-160, and embassy appointments) are coordinated individually with administration via WhatsApp and official channels.',
  },
  {
    q: 'How long does the School Referral process take?',
    a: 'The School Referral stage across more than 40 participating US states typically has an estimated waiting period of 6–10 months, subject to school district hiring calendars and sponsor matching. Placement or timelines are not guaranteed.',
  },
  {
    q: 'How do I receive my Applicant Portal login credentials?',
    a: 'Submit an application for an open position on this page to receive your unique Applicant ID (e.g., STC-0001). Once our administration reviews your profile, your portal credentials will be activated and shared with you.',
  },
  {
    q: 'Are visa issuance and school offers guaranteed?',
    a: 'No. School employment offers are made independently by US schools, and US visa decisions are made exclusively by relevant US consular authorities.',
  },
];

function AnimatedCounter({ value, suffix = '' }: { value: number; suffix?: string }) {
  const [display, setDisplay] = useState(0);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (reduce) {
      setDisplay(value);
      return;
    }
    let frame = 0;
    const totalFrames = 24;
    const timer = setInterval(() => {
      frame += 1;
      setDisplay(Math.round((frame / totalFrames) * value));
      if (frame >= totalFrames) clearInterval(timer);
    }, 24);
    return () => clearInterval(timer);
  }, [value, reduce]);

  return (
    <span className="tabular-nums">
      {display}
      {suffix}
    </span>
  );
}

export function PublicWebsite({
  opportunities,
  stages,
  settings,
  onOpenLogin,
  onApplicationSubmitted,
}: PublicWebsiteProps) {
  const reduceMotion = useReducedMotion();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [selectedOpp, setSelectedOpp] = useState<Opportunity | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedResult, setSubmittedResult] = useState<{
    applicantId: string;
    application: ApplicationSubmission;
  } | null>(null);

  const [formState, setFormState] = useState({
    fullName: '',
    email: '',
    whatsappNumber: '',
    country: '',
    dateOfBirth: '',
    educationalQualification: '',
    subjectSpecialization: '',
    yearsExperience: '2',
    employmentStatus: 'Full-Time Teacher',
    currentlyTeaching: 'Yes',
    positionApplyingFor: '',
    opportunityId: '',
    additionalInfo: '',
    privacyConsent: false,
  });

  const openApplyFor = (opp?: Opportunity) => {
    const target = opp || opportunities[0] || null;
    setSelectedOpp(target);
    setSubmittedResult(null);
    setSubmitError('');
    setFormState((prev) => ({
      ...prev,
      positionApplyingFor: target?.title || prev.positionApplyingFor || 'Special Education Teacher',
      opportunityId: target?.id || '',
      subjectSpecialization: target?.subject || prev.subjectSpecialization,
    }));
    setApplyModalOpen(true);
  };

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (!formState.privacyConsent) {
      setSubmitError('You must review and accept the Privacy Notice and Consent before submitting.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ application: ApplicationSubmission; applicantId: string }>(
        '/api/public/apply',
        {
          method: 'POST',
          body: JSON.stringify({
            ...formState,
            yearsExperience: Number(formState.yearsExperience || 0),
            currentlyTeaching: formState.currentlyTeaching === 'Yes',
          }),
        }
      );
      setSubmittedResult(res);
      onApplicationSubmitted?.();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit application.');
    } finally {
      setSubmitting(false);
    }
  };

  const waDigits = (settings.whatsappNumber || '+91 9482373435').replace(/[^\d]/g, '');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Mark */}
          <a href="#home" className="flex items-center gap-3 whitespace-nowrap shrink-0">
            <BrandLogo size="sm" animateOnMount />
            <span className="text-base sm:text-lg font-extrabold tracking-tight text-[#0B1B3F]">
              {settings.companyName}
            </span>
          </a>

          {/* Zone 2: Nav Links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-700">
            <a href="#home" className="hover:text-[#5B1987] transition-colors whitespace-nowrap shrink-0">
              Home
            </a>
            <a href="#about" className="hover:text-[#5B1987] transition-colors whitespace-nowrap shrink-0">
              About Us
            </a>
            <a href="#opportunities" className="hover:text-[#5B1987] transition-colors whitespace-nowrap shrink-0">
              Opportunities
            </a>
            <a href="#process" className="hover:text-[#5B1987] transition-colors whitespace-nowrap shrink-0">
              Recruitment Process
            </a>
            <a href="#contact" className="hover:text-[#5B1987] transition-colors whitespace-nowrap shrink-0">
              Contact
            </a>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenLogin('APPLICANT')}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B1B3F] text-white text-sm font-semibold hover:bg-[#5B1987] transition-colors whitespace-nowrap shrink-0"
            >
              Applicant Login
            </button>
            <button
              type="button"
              aria-label="Toggle Menu"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-4 space-y-2">
            {[
              ['#home', 'Home'],
              ['#about', 'About Us'],
              ['#opportunities', 'Opportunities'],
              ['#process', 'Recruitment Process'],
              ['#contact', 'Contact'],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                onClick={() => setMobileNavOpen(false)}
                className="block py-2 text-sm font-medium text-slate-700 hover:text-[#5B1987]"
              >
                {label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                onOpenLogin('APPLICANT');
              }}
              className="w-full mt-2 py-2.5 rounded-lg bg-[#0B1B3F] text-white text-sm font-semibold"
            >
              Applicant Login
            </button>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="home" className="relative overflow-hidden bg-[#0B1B3F] text-white">
        <div className="absolute inset-0">
          <img
            src={HERO_NYC_PATH}
            alt="New York City skyline representing US international teaching opportunities"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B1B3F]/95 via-[#0B1B3F]/82 to-[#5B1987]/65" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-3xl"
          >
            <div className="mb-6 inline-block">
              <BrandLogo size="lg" animateOnMount className="shadow-lg" />
            </div>
            <p className="text-sm font-semibold text-purple-200 tracking-wide mb-3">
              {settings.tagline}
            </p>
            <h1
              className="font-extrabold tracking-tight text-white leading-[1.08] mb-6"
              style={{ fontSize: 'clamp(2.25rem, 4.5vw, 3.75rem)', textWrap: 'balance' }}
            >
              YOUR TEACHING CAREER BEGINS IN AMERICA.
            </h1>
            <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-2xl mb-8">
              Discover international teaching opportunities in the United States. Smart Teach Consultancy guides aspiring educators through the recruitment journey, from application preparation to school interviews and subsequent processing.
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <a
                href="#opportunities"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#5B1987] hover:bg-[#6d22a1] text-white text-sm font-semibold shadow-md transition-colors whitespace-nowrap"
              >
                EXPLORE OPPORTUNITIES
                <ArrowRight className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => onOpenLogin('APPLICANT')}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-white text-[#0B1B3F] hover:bg-slate-100 text-sm font-semibold transition-colors whitespace-nowrap"
              >
                APPLICANT LOGIN
              </button>
            </div>
          </motion.div>
        </div>

        {/* Animated Statistics Row below Hero */}
        <div className="relative border-t border-white/15 bg-[#0B1B3F]/85 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white">
                <AnimatedCounter value={40} suffix="+" />
              </div>
              <div className="text-xs sm:text-sm text-slate-300 mt-1">
                Participating US States for School Referrals
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white">
                <AnimatedCounter value={stages.length || 13} />
              </div>
              <div className="text-xs sm:text-sm text-slate-300 mt-1">
                Transparent Recruitment Milestones
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white tabular-nums">
                6–10 mo
              </div>
              <div className="text-xs sm:text-sm text-slate-300 mt-1">
                Estimated School Referral Window
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white">100%</div>
              <div className="text-xs sm:text-sm text-slate-300 mt-1">
                Dedicated Document & WhatsApp Guidance
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* About Smart Teach Consultancy */}
      <section id="about" className="py-16 lg:py-24 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#5B1987] mb-2">
              About Smart Teach Consultancy
            </p>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1B3F] tracking-tight mb-5">
              Structured Pathway for International Educators
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Smart Teach Consultancy serves as the digital and advisory operating hub for qualified international teachers seeking structured teaching placements across accredited American schools.
            </p>
            <p className="text-slate-600 leading-relaxed mb-6">
              Every candidate receives a dedicated Applicant ID, individual 13-stage progression tracking, verified document preparation, transparent fee disclosures, written consultancy agreements, and direct WhatsApp guidance with our recruitment administrators.
            </p>
            <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
              <div>
                <h3 className="text-sm font-semibold text-[#0B1B3F] mb-1">
                  Transparent External Processing
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  All official fees, credential evaluations, and consular forms remain under clear manual administrative coordination.
                </p>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#0B1B3F] mb-1">
                  Protected Candidate Records
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Isolated applicant portals ensure personal credentials, videos, and agreements remain strictly confidential.
                </p>
              </div>
            </div>
          </div>
          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
              <img
                src={ABOUT_CLASSROOM_PATH}
                alt="International educator guiding students in a sunlit American classroom"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Why Choose Us */}
      <section className="py-16 lg:py-20 bg-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#5B1987] mb-2">
              Why Choose Us
            </p>
            <h2 className="text-3xl font-extrabold text-[#0B1B3F] tracking-tight">
              Built for Clarity, Accountability, and Career Readiness
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                num: '01',
                title: 'End-to-End 13-Stage Visibility',
                body: 'Track every milestone from CV submission and SPANTRAN evaluation through school interview training, DS-2019 sponsorship coordination, visa prep, and flight departure.',
              },
              {
                num: '02',
                title: 'Dedicated Interview & Visa Coaching',
                body: 'Receive structured preparation sessions for US school principal interviews as well as consular visa interviews across India and the UAE.',
              },
              {
                num: '03',
                title: 'Written Agreements & Fee Clarity',
                body: 'Every applicant reviews and signs an itemized agreement specifying consultancy services, third-party fee recipients, and individual refund policies.',
              },
            ].map((item) => (
              <div
                key={item.num}
                className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
              >
                <div>
                  <span className="text-xs font-mono-tabular font-semibold text-[#5B1987]">
                    {item.num}.
                  </span>
                  <h3 className="text-lg font-semibold text-[#0B1B3F] mt-2 mb-3">{item.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{item.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Available Teaching Opportunities */}
      <section id="opportunities" className="py-16 lg:py-24 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#5B1987] mb-2">
                Available Teaching Opportunities
              </p>
              <h2 className="text-3xl font-extrabold text-[#0B1B3F] tracking-tight">
                Current US Teaching Vacancies
              </h2>
            </div>
            <p className="text-sm text-slate-600 max-w-md">
              Select a position below to submit your recruitment application and receive your unique Applicant ID.
            </p>
          </div>

          {opportunities.length === 0 ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-10 text-center">
              <p className="text-slate-600 text-sm">
                No active vacancies are published right now. Contact administration on WhatsApp for upcoming cohorts.
              </p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-6">
              {opportunities.map((opp) => (
                <article
                  key={opp.id}
                  className="bg-slate-50 border border-slate-200 rounded-xl p-7 flex flex-col justify-between hover:border-[#5B1987]/50 transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                      <span className="font-semibold text-[#5B1987]">{opp.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span>{opp.location}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-emerald-700">
                        {opp.availabilityStatus}
                      </span>
                    </div>
                    <h3 className="text-xl font-bold text-[#0B1B3F] mb-3">{opp.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed mb-5">{opp.description}</p>

                    <dl className="space-y-2.5 text-xs text-slate-600 border-t border-slate-200 pt-4 mb-6">
                      <div>
                        <dt className="font-semibold text-slate-900 inline">Eligibility: </dt>
                        <dd className="inline">{opp.eligibility}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-slate-900 inline">Education: </dt>
                        <dd className="inline">{opp.educationRequirements}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-slate-900 inline">Experience: </dt>
                        <dd className="inline">{opp.experienceRequirements}</dd>
                      </div>
                    </dl>
                  </div>

                  <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-200">
                    <span className="text-xs text-slate-500 inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#5B1987]" />
                      United States Placement
                    </span>
                    <button
                      type="button"
                      onClick={() => openApplyFor(opp)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B1B3F] hover:bg-[#5B1987] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                    >
                      Apply Now
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* How Our Recruitment Process Works + 13-Step Journey */}
      <section id="process" className="py-16 lg:py-24 bg-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-12 gap-10 items-stretch mb-16">
            <div className="lg:col-span-5">
              <div className="h-full min-h-[260px] rounded-2xl overflow-hidden border border-slate-200 bg-white">
                <img
                  src={PROCESS_OFFICE_PATH}
                  alt="Smart Teach Consultancy advisory conference room"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#5B1987] mb-2">
                How Our Recruitment Process Works
              </p>
              <h2 className="text-3xl font-extrabold text-[#0B1B3F] tracking-tight mb-4">
                13-Step Recruitment Journey
              </h2>
              <p className="text-slate-600 leading-relaxed mb-4">
                Our workflow ensures every credential, video introduction, third-party evaluation, and interview milestone is verified before moving forward. Document stages require administrator approval before unlocking the next stage, while payment and consular coordination steps connect you directly to our advisory team via WhatsApp.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => openApplyFor()}
                  className="px-5 py-2.5 rounded-lg bg-[#5B1987] text-white text-sm font-semibold hover:bg-[#49126e] transition-colors"
                >
                  Start Your Application
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLogin('APPLICANT')}
                  className="px-5 py-2.5 rounded-lg border border-slate-300 bg-white text-[#0B1B3F] text-sm font-semibold hover:bg-slate-100 transition-colors"
                >
                  Track Existing Application
                </button>
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {stages.map((stage) => (
              <div
                key={stage.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                    <span className="font-mono-tabular font-semibold text-[#5B1987]">
                      STEP {String(stage.stepNumber).padStart(2, '0')}
                    </span>
                    <span>
                      {stage.requiresUpload ? 'Document Review' : 'Guided Coordination'}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-[#0B1B3F] mb-2">{stage.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{stage.description}</p>
                </div>
                {stage.indicativeFeeAmount && (
                  <p className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-500 tabular-nums">
                    Indicative fee: {stage.indicativeFeeCurrency} {stage.indicativeFeeAmount}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-16 lg:py-20 bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#5B1987] mb-2">
              Frequently Asked Questions
            </p>
            <h2 className="text-3xl font-extrabold text-[#0B1B3F] tracking-tight">
              Key Program & Process Answers
            </h2>
          </div>
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-slate-50/60">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="p-5">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left"
                  >
                    <span className="text-sm sm:text-base font-semibold text-[#0B1B3F]">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-3 text-sm text-slate-600 leading-relaxed">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="py-16 bg-[#0B1B3F] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid md:grid-cols-2 gap-10 items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-purple-300 mb-2">
              Contact Smart Teach Consultancy
            </p>
            <h2 className="text-3xl font-extrabold tracking-tight mb-4">
              Speak Directly With Administration
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed mb-6 max-w-lg">
              Have questions regarding eligibility, credential evaluation, or school placement timelines? Connect with our international recruitment desk via WhatsApp or email.
            </p>
            <div className="space-y-3 text-sm text-slate-200">
              <div className="flex items-center gap-3">
                <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Official WhatsApp: {settings.whatsappNumber}</span>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-purple-300 shrink-0" />
                <span>Official Email: {settings.email}</span>
              </div>
              <div className="flex items-center gap-3">
                <Globe2 className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Service Region: International Candidates to 40+ US States</span>
              </div>
            </div>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-7">
            <h3 className="text-lg font-semibold mb-2">Ready to Begin?</h3>
            <p className="text-sm text-slate-200 mb-6">
              Submit your online teacher application or reach our advisory desk directly on WhatsApp.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => openApplyFor()}
                className="px-5 py-2.5 rounded-lg bg-white text-[#0B1B3F] text-sm font-semibold hover:bg-slate-100 transition-colors"
              >
                Apply Now
              </button>
              <a
                href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                  'Hello Smart Teach Consultancy, I would like to inquire about US international teaching opportunities.'
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp Administration
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-950 text-slate-400 py-8 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <div>
              <p className="font-semibold text-white">{settings.companyName}</p>
              <p>{settings.tagline}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => setPrivacyModalOpen(true)}
              className="hover:text-white transition-colors"
            >
              Privacy & Document Retention Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenLogin('APPLICANT')}
              className="hover:text-white transition-colors"
            >
              Applicant Portal
            </button>
            <button
              type="button"
              onClick={() => onOpenLogin('ADMIN')}
              className="hover:text-white transition-colors"
            >
              Administrator Portal
            </button>
          </div>
        </div>
      </footer>

      {/* Application Form Modal */}
      {applyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full my-8 overflow-hidden shadow-xl">
            <div className="bg-[#0B1B3F] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold">International Teacher Application</h2>
                <p className="text-xs text-slate-300">
                  {selectedOpp ? selectedOpp.title : 'Smart Teach Consultancy Recruitment'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApplyModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {submittedResult ? (
              <div className="p-8 text-center">
                <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-2xl font-extrabold text-[#0B1B3F] mb-2">
                  Application Submitted Successfully
                </h3>
                <p className="text-sm text-slate-600 mb-6">
                  Your recruitment application has been recorded with status{' '}
                  <span className="font-semibold text-[#5B1987]">NEW APPLICATION</span>. Our administration team has been notified and will generate your Applicant Portal credentials after review.
                </p>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 mb-6 text-left space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Assigned Applicant ID:</span>
                    <span className="font-mono-tabular font-bold text-[#0B1B3F]">
                      {submittedResult.applicantId}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Applicant Name:</span>
                    <span className="font-semibold">{submittedResult.application.fullName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Applied Position:</span>
                    <span className="font-semibold">
                      {submittedResult.application.positionApplyingFor}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap justify-center gap-3">
                  <a
                    href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                      `Hello Smart Teach Consultancy,\nMy name is ${submittedResult.application.fullName}.\nMy Applicant ID is ${submittedResult.applicantId}.\nI have just submitted my application for ${submittedResult.application.positionApplyingFor}.\nKindly guide me on my portal activation.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Notify Admin on WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => setApplyModalOpen(false)}
                    className="px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-100"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleApplySubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                {submitError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                    {submitError}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      required
                      value={formState.fullName}
                      onChange={(e) => setFormState({ ...formState, fullName: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#5B1987]"
                      placeholder="e.g., Muhammed Ashfaq"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Address *
                    </label>
                    <input
                      required
                      type="email"
                      value={formState.email}
                      onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#5B1987]"
                      placeholder="educator@example.com"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      WhatsApp Number *
                    </label>
                    <input
                      required
                      value={formState.whatsappNumber}
                      onChange={(e) =>
                        setFormState({ ...formState, whatsappNumber: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#5B1987]"
                      placeholder="+91 9876543210"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Country of Residence *
                    </label>
                    <input
                      required
                      value={formState.country}
                      onChange={(e) => setFormState({ ...formState, country: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#5B1987]"
                      placeholder="e.g., India / UAE"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Date of Birth *
                    </label>
                    <input
                      required
                      type="date"
                      value={formState.dateOfBirth}
                      onChange={(e) => setFormState({ ...formState, dateOfBirth: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#5B1987]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Educational Qualification *
                    </label>
                    <input
                      required
                      value={formState.educationalQualification}
                      onChange={(e) =>
                        setFormState({ ...formState, educationalQualification: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#5B1987]"
                      placeholder="e.g., M.Ed., B.Ed. Special Education"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Subject Specialization *
                    </label>
                    <input
                      required
                      value={formState.subjectSpecialization}
                      onChange={(e) =>
                        setFormState({ ...formState, subjectSpecialization: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#5B1987]"
                      placeholder="e.g., Special Education / Spanish"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Years of Teaching Experience *
                    </label>
                    <input
                      required
                      type="number"
                      min="0"
                      max="60"
                      value={formState.yearsExperience}
                      onChange={(e) =>
                        setFormState({ ...formState, yearsExperience: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#5B1987]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Current Employment Status *
                    </label>
                    <input
                      required
                      value={formState.employmentStatus}
                      onChange={(e) =>
                        setFormState({ ...formState, employmentStatus: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#5B1987]"
                      placeholder="e.g., Full-time Secondary Teacher"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Currently Teaching? *
                    </label>
                    <select
                      value={formState.currentlyTeaching}
                      onChange={(e) =>
                        setFormState({ ...formState, currentlyTeaching: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#5B1987]"
                    >
                      <option value="Yes">Yes</option>
                      <option value="No">No</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Position Applying For *
                  </label>
                  <select
                    value={formState.positionApplyingFor}
                    onChange={(e) => {
                      const chosen = opportunities.find((o) => o.title === e.target.value);
                      setFormState({
                        ...formState,
                        positionApplyingFor: e.target.value,
                        opportunityId: chosen?.id || '',
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#5B1987]"
                  >
                    {opportunities.map((o) => (
                      <option key={o.id} value={o.title}>
                        {o.title}
                      </option>
                    ))}
                    <option value="General US Teaching Pool">General US Teaching Pool</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Additional Information
                  </label>
                  <textarea
                    rows={3}
                    value={formState.additionalInfo}
                    onChange={(e) =>
                      setFormState({ ...formState, additionalInfo: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#5B1987]"
                    placeholder="Certifications, grade levels taught, preferred US regions, or questions..."
                  />
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div className="flex items-start gap-2.5 text-xs text-slate-600 mb-3">
                    <ShieldCheck className="w-4 h-4 text-[#5B1987] shrink-0 mt-0.5" />
                    <p>
                      <strong>Privacy & Consent Notice:</strong> Smart Teach Consultancy collects your application details solely for international teacher recruitment evaluation, portal account setup, and, with your subsequent consent, referral to authorized US exchange visitor sponsors and participating US schools.
                    </p>
                  </div>
                  <label className="flex items-start gap-2.5 cursor-pointer text-xs font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={formState.privacyConsent}
                      onChange={(e) =>
                        setFormState({ ...formState, privacyConsent: e.target.checked })
                      }
                      className="mt-0.5 rounded border-slate-300 text-[#5B1987]"
                    />
                    <span>
                      I consent to Smart Teach Consultancy processing my application information under this Privacy & Document Retention Policy.
                    </span>
                  </label>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setApplyModalOpen(false)}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-6 py-2.5 rounded-lg bg-[#0B1B3F] hover:bg-[#5B1987] text-white text-sm font-semibold disabled:opacity-60 transition-colors"
                  >
                    {submitting ? 'Submitting...' : 'Submit Application'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Privacy & Document Retention Policy Modal */}
      {privacyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#0B1B3F] flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-[#5B1987]" />
                Data Privacy & Document Retention Policy
              </h3>
              <button
                type="button"
                onClick={() => setPrivacyModalOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
              <p>
                <strong>1. Data Isolation:</strong> Applicant records, uploaded CVs, introduction videos, payment logs, and signed agreements are strictly isolated per Applicant ID. No candidate may view another candidate’s records.
              </p>
              <p>
                <strong>2. Explicit Consent for Sharing:</strong> Introduction videos and recruitment dossiers are shared with US schools and exchange visitor sponsors only after explicit applicant consent.
              </p>
              <p>
                <strong>3. Document Retention:</strong> Active recruitment files are organized in private consultancy Google Drive folders during active candidacy and archived upon completion or withdrawal. We never store banking passwords or government portal login passwords.
              </p>
            </div>
            <div className="mt-6 text-right">
              <button
                type="button"
                onClick={() => setPrivacyModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#0B1B3F] text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
