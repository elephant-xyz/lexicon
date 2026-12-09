import React, { useEffect, useState } from 'react';
import { ArrowUpIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { scrollBehavior } from '@/utils/a11y';

/** Floating "back to top", shown once the page is scrolled past the header. */
const ScrollToTopButton: React.FC = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handleScroll = () => setVisible(window.scrollY > 300);

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  if (!visible) return null;

  return (
    <Button
      variant="outline"
      size="icon"
      onClick={() => window.scrollTo({ top: 0, behavior: scrollBehavior() })}
      title="Scroll to top"
      aria-label="Scroll to top"
      className="fixed right-4 bottom-4 z-20 sm:right-6 sm:bottom-6"
    >
      <ArrowUpIcon aria-hidden="true" />
    </Button>
  );
};

export default ScrollToTopButton;
