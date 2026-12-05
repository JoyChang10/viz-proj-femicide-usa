import './janedoe.css'

export default function JaneDoeSection() {
  return (
    <section className="jane-doe-section" aria-label="Unidentified women in NamUs compared with Jane Does in Women Count USA">
      <iframe
        className="jd-frame"
        src="/charts/wc_vs_namus.html"
        title="Dot chart comparing unidentified women in NamUs with Jane Does counted by Women Count USA, 1950 to 2023"
        loading="lazy"
      />
      <p className="jd-text">Anyone can <a href="https://namus.nij.ojp.gov/" target="_blank" rel="noreferrer">search NamUs</a> to help bring her name home.</p>
    </section>
  )
}