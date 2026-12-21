import { Station } from '../types';

export interface StationBillingBreakdown {
  elapsedSeconds: number;
  totalStationCost: number;
  totalBuffetCost: number;
  grandTotal: number;
  roundsBreakdown: Array<{
    pads: number;
    durationSec: number;
    cost: number;
  }>;
  isExpired: boolean;
  remainingSeconds: number; // For prepaid mode
  remainingBalance: number; // Remaining prepaid amount counting down
  prepaidPercentLeft: number; // 0 to 100%
  initialPrepaidAmount: number;
  overtimeCost: number;
}

export function getStationHourlyRate(station: Station, pads: number = 1): number {
  if (station.category === 'console' || station.category === 'ps5') {
    switch (pads) {
      case 1:
        return station.rate1 || station.rate || 90000;
      case 2:
        return station.rate2 || (station.rate1 ? station.rate1 * 1.3 : 120000);
      case 3:
        return station.rate3 || (station.rate1 ? station.rate1 * 1.6 : 150000);
      case 4:
        return station.rate4 || (station.rate1 ? station.rate1 * 1.9 : 180000);
      default:
        return station.rate1 || 90000;
    }
  }
  // For Billiards, VR, PC
  return station.rate || station.rate1 || 120000;
}

export function calculateCurrentStationBill(
  station: Station,
  now: number = Date.now()
): StationBillingBreakdown {
  if (station.status === 'free' || !station.startTime) {
    return {
      elapsedSeconds: 0,
      totalStationCost: 0,
      totalBuffetCost: 0,
      grandTotal: 0,
      roundsBreakdown: [],
      isExpired: false,
      remainingSeconds: 0,
      remainingBalance: 0,
      prepaidPercentLeft: 100,
      initialPrepaidAmount: 0,
      overtimeCost: 0,
    };
  }

  // Calculate current active duration in seconds
  let activeElapsedSec = 0;
  if (station.status === 'paused') {
    const pauseTime = station.pausedAt || now;
    activeElapsedSec = Math.max(0, Math.floor((pauseTime - station.startTime) / 1000));
  } else {
    activeElapsedSec = Math.max(0, Math.floor((now - station.startTime) / 1000));
  }

  // Calculate buffet cost
  const totalBuffetCost = (station.sessionBuffetOrders || []).reduce(
    (sum, order) => sum + order.price * order.quantity,
    0
  );

  // Gamepad rounds calculation (for Consoles with multi-pads)
  const roundsBreakdown: Array<{ pads: number; durationSec: number; cost: number }> = [];
  let totalStationCost = 0;

  if (station.gamepadRounds && station.gamepadRounds.length > 0) {
    let accumulatedSec = 0;

    station.gamepadRounds.forEach((round, index) => {
      const isLast = index === station.gamepadRounds.length - 1;
      let roundSec = 0;

      if (round.endTime) {
        roundSec = Math.max(0, Math.floor((round.endTime - round.startTime) / 1000));
      } else if (isLast) {
        // Current open round
        roundSec = Math.max(0, activeElapsedSec - accumulatedSec);
      }

      accumulatedSec += roundSec;
      const hourlyRate = round.hourlyRate ?? getStationHourlyRate(station, round.pads);
      const roundCost = Math.round((roundSec / 3600) * hourlyRate);

      roundsBreakdown.push({
        pads: round.pads,
        durationSec: roundSec,
        cost: roundCost,
      });

      totalStationCost += roundCost;
    });
  } else {
    // Single rate based on current controllersCount
    const hourlyRate = getStationHourlyRate(station, station.controllersCount || 1);
    totalStationCost = Math.round((activeElapsedSec / 3600) * hourlyRate);
    roundsBreakdown.push({
      pads: station.controllersCount || 1,
      durationSec: activeElapsedSec,
      cost: totalStationCost,
    });
  }

  // Prepaid countdown calculation
  let isExpired = false;
  let remainingSeconds = 0;
  let remainingBalance = 0;
  let prepaidPercentLeft = 100;
  let initialPrepaidAmount = 0;
  let overtimeCost = 0;

  if (station.mode === 'prepaid') {
    const hourlyRate = getStationHourlyRate(station, station.controllersCount || 1);
    const initialAmount =
      station.prepaidAmount ||
      (station.targetMinutes ? Math.round((station.targetMinutes / 60) * hourlyRate) : 0);
    initialPrepaidAmount = initialAmount;

    // Remaining money counting down
    remainingBalance = Math.max(0, initialAmount - totalStationCost);

    if (initialAmount > 0) {
      overtimeCost = Math.max(0, totalStationCost - initialAmount);
      prepaidPercentLeft = Math.max(0, Math.min(100, Math.round((remainingBalance / initialAmount) * 100)));
      remainingSeconds = hourlyRate > 0 ? Math.max(0, Math.floor((remainingBalance / hourlyRate) * 3600)) : 0;

      if (totalStationCost >= initialAmount || remainingBalance <= 0) {
        isExpired = true;
      }
    } else if (station.targetMinutes && station.targetMinutes > 0) {
      const targetSec = station.targetMinutes * 60;
      remainingSeconds = Math.max(0, targetSec - activeElapsedSec);
      prepaidPercentLeft = Math.max(0, Math.min(100, Math.round((remainingSeconds / targetSec) * 100)));
      if (activeElapsedSec >= targetSec) {
        isExpired = true;
        const estimatedTargetAmount = Math.round((station.targetMinutes / 60) * hourlyRate);
        initialPrepaidAmount = estimatedTargetAmount;
        overtimeCost = Math.max(0, totalStationCost - estimatedTargetAmount);
      }
    }
  }

  return {
    elapsedSeconds: activeElapsedSec,
    totalStationCost,
    totalBuffetCost,
    grandTotal: totalStationCost + totalBuffetCost,
    roundsBreakdown,
    isExpired,
    remainingSeconds,
    remainingBalance,
    prepaidPercentLeft,
    initialPrepaidAmount,
    overtimeCost,
  };
}
