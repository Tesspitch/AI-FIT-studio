import slowSawasdee from '../../assets/maneevej/1-1.mp4'
import slowMoPaeng from '../../assets/maneevej/1-2.mp4'
import slowRemoveShirt from '../../assets/maneevej/1-3.mp4'
import slowBackstroke from '../../assets/maneevej/1-4.mp4'
import slowReleaseEnergy from '../../assets/maneevej/1-5.mp4'
import fastSawasdee from '../../assets/maneevej/2-1.mp4'
import fastMoPaeng from '../../assets/maneevej/2-2.mp4'
import fastRemoveShirt from '../../assets/maneevej/2-3.mp4'
import fastBackstroke from '../../assets/maneevej/2-4.mp4'
import fastReleaseEnergy from '../../assets/maneevej/2-5.mp4'
import type { ManeevejExercise } from './maneevej'

type ManeevejSpeed = 'slow' | 'fast'

export type ManeevejVariant = {
  speed: ManeevejSpeed
  name: string
  url: string
  clips: Record<ManeevejExercise['id'], string>
}

const routineUrl = '/studio?routine=maneevej'

export const maneevejVariants: Record<ManeevejSpeed, ManeevejVariant> = {
  slow: {
    speed: 'slow',
    name: 'ชุดบริหารมณีเวช 5 ท่า (ช้า)',
    url: routineUrl,
    clips: {
      sawasdee: slowSawasdee,
      'mo-paeng': slowMoPaeng,
      'remove-shirt': slowRemoveShirt,
      backstroke: slowBackstroke,
      'release-energy': slowReleaseEnergy,
    },
  },
  fast: {
    speed: 'fast',
    name: 'ชุดบริหารมณีเวช 5 ท่า (เร็ว)',
    url: routineUrl + '&speed=fast',
    clips: {
      sawasdee: fastSawasdee,
      'mo-paeng': fastMoPaeng,
      'remove-shirt': fastRemoveShirt,
      backstroke: fastBackstroke,
      'release-energy': fastReleaseEnergy,
    },
  },
}
