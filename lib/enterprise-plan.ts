// Pilot terms. Checkout remains disabled until billing and provisioning are complete.
export const enterprisePilot = { monthlyAmount:2999, teacherSeats:5, additionalSeatAmount:500, selfServiceMaxSeats:49 } as const;
export function enterpriseMonthlyAmount(seats:number):number {
 if(!Number.isInteger(seats)||seats<1||seats>enterprisePilot.selfServiceMaxSeats) throw new RangeError('Choose between 1 and 49 teacher seats.');
 return enterprisePilot.monthlyAmount+Math.max(0,seats-enterprisePilot.teacherSeats)*enterprisePilot.additionalSeatAmount;
}
