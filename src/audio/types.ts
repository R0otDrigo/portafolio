export type Sfx =
  | 'tick' // paso de un control o cambio pequeño
  | 'open' // se abre una ventana
  | 'close'
  | 'switch' // cambio de escritorio
  | 'key' // tecla en la terminal
  | 'good' // acierto, zona recuperada
  | 'bad' // error, plan descartado
  | 'thud' // golpe físico (clavar la sonda)
  | 'beep' // pitido del dispositivo

export type AmbienceId = 'inicio' | 'perfil' | 'solcito' | 'aula' | 'kchimbos' | 'dj' | 'plaza' | 'reverde' | 'ghostshell' | 'contacto'

/** Los cuatro carriles de cada canción sintetizada. */
export type Lane = 'drums' | 'bass' | 'melody' | 'voice'

export interface Sound {
  readonly enabled: boolean
  /** Debe llamarse desde un gesto del usuario. */
  setEnabled(on: boolean): Promise<void>
  /** No hace nada si el sonido está apagado. */
  play(name: Sfx, options?: { pitch?: number; pan?: number; gain?: number }): void
  /** Cruza suavemente al ambiente de un escritorio. */
  ambience(id: AmbienceId): void
  /** Canciones sintetizadas para la escena del DJ: dos platos, cuatro carriles. */
  decks: {
    start(): void
    stop(): void
    /** Volumen de 0 a 1 con rampa corta. */
    setLane(deck: 'A' | 'B', lane: Lane, gain: number): void
    setBpm(bpm: number): void
    /** Posición en beats desde start(). Sin sonido avanza igual, con reloj propio. */
    beat(): number
  }
  /** Nivel de 0 a 1 de la salida, para animar cosas. 0 si está apagado. */
  level(): number
}
