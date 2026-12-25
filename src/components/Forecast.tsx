import { useState } from 'react'
import { invariant } from '../content/ui/invariants'
import ui from '../content/ui/labels'
import { useTranslate } from '../lib/i18n'
import { translationHash } from '../lib/translationHash'
import '../styles/forecast.css'

const w = ui.walkthrough
const cities = [
  { name: w.boston, condition: w.cloud, degrees: 16, sky: 'cloud' },
  { name: w.madrid, condition: w.sun, degrees: 24, sky: 'sun' },
  { name: w.tokyo, condition: w.rain, degrees: 19, sky: 'rain' },
]

function Sky({ sky }: { sky: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 124 96"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {sky !== 'rain' && (
        <g transform={sky === 'sun' ? 'translate(62 48)' : 'translate(76 36)'}>
          <circle r="22" fill="var(--sun)" stroke="#b37b24" strokeWidth="1.6" />
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              transform={`rotate(${i * 30})`}
              d="M0 -30v-8"
              stroke="var(--sun-rays)"
              strokeWidth="3.5"
            />
          ))}
        </g>
      )}
      {sky !== 'sun' && (
        <g transform={sky === 'rain' ? 'translate(9 -14)' : 'translate(0 0)'}>
          <path
            d="M26 83a17 17 0 0 1 -1 -34 26 26 0 0 1 51 0 17 17 0 0 1 0 34Z"
            fill={sky === 'rain' ? '#b9b6df' : '#f3f1ff'}
            stroke="#7362ad"
            strokeWidth="2"
          />
          <path d="M22 74h41" stroke="#9483cc" strokeWidth="3" opacity=".48" />
          {sky === 'rain' && (
            <path d="M30 91l-5 9m24 -9 -7 14m26 -14 -5 9" stroke="#639dcf" strokeWidth="4" />
          )}
        </g>
      )}
    </svg>
  )
}

export function useForecast() {
  const [city, setCity] = useState(cities[0])
  const [fahrenheit, setFahrenheit] = useState(false)
  return { city, setCity, fahrenheit, setFahrenheit }
}

export function Forecast({
  forecast,
  disabled,
}: {
  forecast: ReturnType<typeof useForecast>
  disabled: boolean
}) {
  const gt = useTranslate()
  const { city, setCity, fahrenheit, setFahrenheit } = forecast
  return (
    <div className="forecast">
      <div className="forecast-tabs">
        {cities.map((place) => (
          <button
            key={place.sky}
            disabled={disabled}
            type="button"
            aria-pressed={place === city}
            onClick={() => setCity(place)}
            data-_gt-hash={translationHash(place.name)}
          >
            {gt(place.name)}
          </button>
        ))}
      </div>
      <div className="forecast-now">
        <Sky sky={city.sky} />
        <div>
          <div className="forecast-temp">
            {fahrenheit ? Math.round(city.degrees * 1.8 + 32) : city.degrees}°
          </div>
          <span key={city.sky} data-_gt-hash={translationHash(city.condition)}>
            {gt(city.condition)}
          </span>
        </div>
      </div>
      <div className="forecast-units">
        {[invariant.celsius, invariant.fahrenheit].map((unit, index) => (
          <button
            key={unit}
            disabled={disabled}
            type="button"
            aria-pressed={fahrenheit === Boolean(index)}
            onClick={() => setFahrenheit(Boolean(index))}
          >
            {unit}
          </button>
        ))}
      </div>
    </div>
  )
}
