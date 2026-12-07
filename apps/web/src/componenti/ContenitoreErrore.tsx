import { Component, Fragment, type ErrorInfo, type ReactNode } from 'react'
import { Button } from './Button'
import { EmptyState } from './EmptyState'

interface Props {
  children: ReactNode
  /** Cambia quando si cambia pagina: l'errore di una pagina non resta sulle altre. */
  chiave?: string
}

interface Stato {
  errore: boolean
  tentativo: number
}

/**
 * Contenitore d'errore: se una schermata si rompe mentre viene disegnata, invece della pagina bianca
 * si vede un messaggio con "Riprova" (rimonta la pagina) e "Torna all'inizio". Niente invio a servizi esterni.
 */
export class ContenitoreErrore extends Component<Props, Stato> {
  state: Stato = { errore: false, tentativo: 0 }

  static getDerivedStateFromError(): Partial<Stato> {
    return { errore: true }
  }

  componentDidCatch(errore: Error, info: ErrorInfo) {
    console.error('Errore di schermata', errore, info.componentStack)
  }

  componentDidUpdate(precedenti: Props) {
    if (this.state.errore && precedenti.chiave !== this.props.chiave) {
      this.setState({ errore: false })
    }
  }

  render() {
    if (!this.state.errore) {
      // Il tentativo nella chiave rimonta da zero i figli dopo "Riprova".
      return <Fragment key={this.state.tentativo}>{this.props.children}</Fragment>
    }
    return (
      <main>
        <EmptyState
          title="Qualcosa è andato storto"
          description="Questa schermata ha avuto un problema. I tuoi dati sono al sicuro: riprova, oppure torna all'inizio."
          action={
            <>
              <Button
                variant="primary"
                onClick={() =>
                  this.setState((s) => ({ errore: false, tentativo: s.tentativo + 1 }))
                }
              >
                Riprova
              </Button>{' '}
              <Button variant="text" onClick={() => window.location.assign('/')}>
                Torna all'inizio
              </Button>
            </>
          }
        />
      </main>
    )
  }
}
