import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Crown, Trophy } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useOnboarding } from '@/contexts/OnboardingContext';
import {
  getDailyRenewalInfo,
  getTriviaUnlimitedRemainingLabel,
  isTriviaUnlimitedActive,
} from '@/lib/dailyTrivia';
import { ActivityCard } from './ActivityCard';

/**
 * Bağımsız Günlük Genel Kültür Bilgi Yarışması hızlı başlatıcı bildirimi.
 * Pazartesi Şans Çarkı bildirimiyle aynı modern tasarım dilini ve gerçek zamanlı
 * günlük yenilenme geri sayımını paylaşır; yalnızca ana sayfada görünür.
 */
const DailyTriviaLauncher = () => {
  const { user, profile } = useAuth();
  const { isTourOpen } = useOnboarding();
  const navigate = useNavigate();
  const location = useLocation();
  const [dismissed, setDismissed] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const handleTriviaUpdated = () => setNowTick(Date.now());
    window.addEventListener('econnotes:trivia-updated', handleTriviaUpdated);
    return () => {
      window.removeEventListener('econnotes:trivia-updated', handleTriviaUpdated);
    };
  }, []);

  // Real-time countdown aligned to canonical Europe/Istanbul midnight renewal (never resets on refresh)
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  if (!user || dismissed || isTourOpen || location.pathname !== '/') return null;

  const nowDate = new Date(nowTick);
  const unlimitedActive = isTriviaUnlimitedActive(user, profile, nowDate);
  const unlimitedLabel = unlimitedActive
    ? getTriviaUnlimitedRemainingLabel(user, profile, nowDate)
    : '';
  const renewal = getDailyRenewalInfo(nowDate);

  return (
    <ActivityCard
      title="Günlük Bilgi Yarışması"
      icon={unlimitedActive ? <Crown className="size-6 text-amber-200" /> : <Trophy className="size-6" />}
      ready={unlimitedActive}
      status={unlimitedLabel ? 'Sınırsız not · ' + unlimitedLabel : 'Yeni yarışmaya ' + renewal.compactTime}
      onOpen={() => navigate('/gunluk-yarisma')}
      dismissLabel="Günlük yarışma kutusunu gizle"
      onDismiss={() => setDismissed(true)}
    />
  );
};

export default DailyTriviaLauncher;
