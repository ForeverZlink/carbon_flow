import { useState } from 'react';
import { MotionConfig } from 'motion/react';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { JudgeImpactBanner } from './components/JudgeImpactBanner';
import { HowItWorksSection } from './components/HowItWorksSection';
import { CauseSection } from './components/CauseSection';
import { NatureSimulatorSection } from './components/NatureSimulatorSection';
import { FinalCtaFooter } from './components/FinalCtaFooter';
import { ProjectStoryModal } from './components/ProjectStoryModal';

export default function App() {
  const [storyOpen, setStoryOpen] = useState(false);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F7F6F2] text-slate-950">
        <Navbar onOpenStory={() => setStoryOpen(true)} />

        <main>
          <HeroSection onOpenStory={() => setStoryOpen(true)} />
          <JudgeImpactBanner />
          <HowItWorksSection />
          <CauseSection />
          <NatureSimulatorSection />
        </main>

        <FinalCtaFooter onOpenStory={() => setStoryOpen(true)} />

        <ProjectStoryModal isOpen={storyOpen} onClose={() => setStoryOpen(false)} />
      </div>
    </MotionConfig>
  );
}
