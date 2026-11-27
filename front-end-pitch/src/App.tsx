import { useState } from 'react';
import { MotionConfig } from 'motion/react';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { JudgeImpactBanner } from './components/JudgeImpactBanner';
import { CauseSection } from './components/CauseSection';
import { HowItWorksSection } from './components/HowItWorksSection';
import { NatureSimulatorSection } from './components/NatureSimulatorSection';
import { FinalCtaFooter } from './components/FinalCtaFooter';
import { ProjectStoryModal } from './components/ProjectStoryModal';

export default function App() {
  const [storyOpen, setStoryOpen] = useState(false);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F5F2E9] text-[#111D18]">
        <Navbar onOpenStory={() => setStoryOpen(true)} />

        <main>
          <HeroSection onOpenStory={() => setStoryOpen(true)} />
          <JudgeImpactBanner />
          <CauseSection />
          <HowItWorksSection />
          <NatureSimulatorSection />
        </main>

        <FinalCtaFooter onOpenStory={() => setStoryOpen(true)} />

        <ProjectStoryModal isOpen={storyOpen} onClose={() => setStoryOpen(false)} />
      </div>
    </MotionConfig>
  );
}
