import './photo-banner.css'

export default function PhotoBannerSection() {
  return (
    <div className="photo-banner">
      <img
        className="site-collage"
        src="/images/collage.webp"
        alt="A collage of photos of women and girls killed by men in the United States, documented by Women Count USA"
      />
      <p className="site-collage-credit">
        Photos courtesy of <a href="https://womencountusa.org/" target="_blank" rel="noreferrer">Women Count USA</a>, used with permission.
      </p>
    </div>
  )
}