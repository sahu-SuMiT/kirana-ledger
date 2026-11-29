FROM nginx:1.27-alpine

# Static site: no backend, no keys needed.
COPY index.html styles.css parser.js app.js /usr/share/nginx/html/

EXPOSE 80
