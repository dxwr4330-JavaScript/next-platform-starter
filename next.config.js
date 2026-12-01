/** @type {import('next').NextConfig} */
const nextConfig = {
  reactCompiler: true,
  async redirects() {
    // EL COMPANY Engine Lab is a static PWA served from public/elcompany
    return [
      { source: '/elcompany', destination: '/elcompany/index.html', permanent: false },
      { source: '/engine-lab', destination: '/elcompany/index.html', permanent: false }
    ];
  }
};

export default nextConfig;
