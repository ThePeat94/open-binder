package cards

// WithoutPauses keeps tests fast.
func (l *LocalNames) WithoutPauses() *LocalNames {
	l.pauseAfterCard, l.pauseAfterSearch = 0, 0
	return l
}
