package io.lexora.infrastructure.frontend;

import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

import java.io.IOException;

/**
 * Serves the Angular application packaged by lexora-frontend under {@code META-INF/resources}, so that one jar runs
 * the API and its front end on the same origin.
 *
 * <ul>
 *   <li>A file that exists is served; browsers check it again on each use ({@code no-cache} with ETag / Last-Modified
 *       answers 304), so a new version is seen at once, and the hashed scripts are not downloaded again.</li>
 *   <li>A screen path ({@code /dossiers/2}, no extension) gets {@code index.html}: Angular's router shows the
 *       screen, also after a reload or from a bookmark.</li>
 *   <li>{@code /api/...} never falls back to the application: an unknown endpoint stays a 404.</li>
 * </ul>
 * The contract under {@code static/openapi} is served by the same handler.
 */
@Configuration(proxyBeanMethods = false)
class FrontendConfiguration implements WebMvcConfigurer {

    private static final String INDEX = "index.html";

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/**")
                .addResourceLocations("classpath:/META-INF/resources/", "classpath:/static/")
                .setCacheControl(CacheControl.noCache())
                .resourceChain(true)
                .addResolver(new ScreenFallbackResolver());
    }

    /** The file asked for, or index.html for a screen of the application. */
    static final class ScreenFallbackResolver extends PathResourceResolver {

        @Override
        protected Resource getResource(String resourcePath, Resource location) throws IOException {
            Resource requested = super.getResource(resourcePath, location);
            if (requested != null) {
                return requested;
            }
            return isScreen(resourcePath) ? super.getResource(INDEX, location) : null;
        }

        static boolean isScreen(String path) {
            String last = path.substring(path.lastIndexOf('/') + 1);
            return !path.startsWith("api/") && !path.equals("api") && !path.startsWith("actuator")
                    && !last.contains(".");
        }
    }
}
