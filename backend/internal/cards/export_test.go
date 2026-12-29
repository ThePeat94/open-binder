package cards

const MaxWaiting = maxWaiting

func (l *LocalNames) Waiting() int { return int(l.waiting.Load()) }

// WithoutPauses keeps tests fast.
func (l *LocalNames) WithoutPauses() *LocalNames {
	l.pauseAfterCard, l.pauseAfterSearch = 0, 0
	return l
}
