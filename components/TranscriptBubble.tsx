import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface TranscriptBubbleProps {
  text: string;
  isListening: boolean;
}

const TranscriptBubble: React.FC<TranscriptBubbleProps> = ({ text, isListening }) => {
  return (
    <div className="w-full flex justify-center pointer-events-none z-30">
      <AnimatePresence>
        {(text || isListening) && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="bg-black/60 backdrop-blur-xl border border-white/15 px-5 py-2.5 rounded-2xl shadow-2xl max-w-lg text-center"
          >
            {isListening && !text ? (
              <div className="flex items-center space-x-2 py-1">
                <div className="w-2 h-2 bg-rose-400 rounded-full animate-bounce" style={{ animationDelay: '0s' }} />
                <div className="w-2 h-2 bg-rose-400 rounded-full animate-bounce" style={{ animationDelay: '0.15s' }} />
                <div className="w-2 h-2 bg-rose-400 rounded-full animate-bounce" style={{ animationDelay: '0.3s' }} />
              </div>
            ) : (
              <p className="text-sm sm:text-base font-light text-white font-space">
                &ldquo;{text}&rdquo;
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default TranscriptBubble;
