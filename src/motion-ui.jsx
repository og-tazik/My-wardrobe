import React, {useEffect, useRef} from 'react';
import {motion, useReducedMotion, useIsPresent, useAnimationControls} from 'motion/react';
import {Heart} from 'lucide-react';
import {Card} from '@/components/ui/card';

export const timing = {type: 'tween', ease: 'easeOut', duration: .18};
const MotionCard = motion.create(Card);

export function AnimatedCard({index = 0, outfit = false, ...props}) {
  const reduced = useReducedMotion();
  const present = useIsPresent();
  return <MotionCard {...props} inert={present ? undefined : true}
    layout={reduced ? false : 'position'}
    initial={{opacity: 0, y: outfit && !reduced ? 6 : 0}}
    animate={{opacity: 1, y: 0}}
    exit={{opacity: 0, pointerEvents: 'none', transition: {...timing, delay: 0}}}
    transition={{...timing, delay: outfit && !reduced ? index * .03 : 0, layout: timing}}/>;
}

export function ContentTransition({children, transitionKey}) {
  const controls = useAnimationControls();
  useEffect(() => {
    controls.start({opacity: [0, 1], transition: {...timing, duration: .15}});
  }, [transitionKey, controls]);
  return <motion.section animate={controls}>{children}</motion.section>;
}

export function FavoriteHeart({saved}) {
  const reduced = useReducedMotion();
  const controls = useAnimationControls();
  const previous = useRef(saved);
  useEffect(() => {
    if (previous.current !== saved && !reduced) {
      controls.start({scale: [1, 1.12, 1], transition: {...timing, duration: .12}});
    }
    if (reduced) controls.set({scale: 1});
    previous.current = saved;
  }, [saved, reduced, controls]);
  return <motion.span className="favorite-heart" animate={controls}>
    <Heart aria-hidden="true" fill={saved ? 'currentColor' : 'none'}/>
  </motion.span>;
}
