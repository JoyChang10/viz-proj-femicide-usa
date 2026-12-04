import './photo-banner.css'

export default function PhotoBannerSection() {
  return (
    <div className="photo-banner">
      <div className="banner-frame">
        <img
          className="site-collage"
          src="/images/collage.webp"
          alt="A collage of photos of women and girls killed by men in the United States, documented by Women Count USA"
        />
        <h1 className="banner-title">Femicide in the U.S.</h1>
        <span className="banner-title banner-outline" aria-hidden="true">Femicide in the U.S.</span>
      </div>
      <p className="site-collage-credit">
        Photos courtesy of <a href="https://womencountusa.org/" target="_blank" rel="noreferrer">Women Count USA</a>, used with permission.
      </p>
    </div>
  )
}